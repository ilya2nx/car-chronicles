import { Component, DestroyRef, inject, OnInit, input, output } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import {
	IonItem,
	IonLabel,
	IonList,
	IonInput,
	IonTextarea,
	IonSelect,
	IonSelectOption,
} from '@ionic/angular/standalone';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { CarEvent, ExpenseCategory } from '../../../../../models/event.model';
import type { EventFormPayload, EventFormPayloadChange } from '../event-form.payload';
import { formOdometerToKilometers, parseNum } from '../event-form.util';
import { SettingsService } from '../../../../../services/settings.service';
import { getCurrencySymbol, getDistanceUnitLabel, kilometersToDisplay } from '../../../../../utils/units-format.util';
import { EXPENSE_CATEGORY_OPTIONS } from '../../../../../utils/expense-category.util';

@Component({
	selector: 'app-expense-event-form',
	standalone: true,
	imports: [ReactiveFormsModule, IonItem, IonLabel, IonList, IonInput, IonTextarea, IonSelect, IonSelectOption],
	templateUrl: './expense-event-form.component.html',
	styleUrls: ['./expense-event-form.component.scss'],
})
export class ExpenseEventFormComponent implements OnInit {
	private readonly fb = inject(FormBuilder);
	private readonly destroyRef = inject(DestroyRef);
	private readonly settings = inject(SettingsService);
	private storedOdometerKm: number | null = null;

	readonly disabled = input<boolean>(false);
	readonly initialEvent = input<CarEvent | null>(null);
	readonly payloadChange = output<EventFormPayloadChange>();

	readonly categoryOptions = EXPENSE_CATEGORY_OPTIONS;

	form: FormGroup = this.fb.nonNullable.group({
		eventDate: [new Date().toISOString().slice(0, 10), [Validators.required]],
		category: ['other' as ExpenseCategory, [Validators.required]],
		cost: [null as number | null, [Validators.required, Validators.min(0)]],
		odometer: [null as number | null, [Validators.min(0)]],
		notes: [''],
	});

	protected get currencySymbol(): string {
		return getCurrencySymbol(this.settings.currency());
	}

	protected get distanceUnitLabel(): string {
		return getDistanceUnitLabel(this.settings.distanceUnit());
	}

	public ngOnInit(): void {
		const init: CarEvent | null = this.initialEvent();
		if (init?.eventTypeName === 'expense') {
			this.storedOdometerKm = init.odometer ?? null;
			this.form.patchValue({
				eventDate: init.date.toISOString().slice(0, 10),
				category: init.metadata.category,
				cost: init.cost ?? null,
				odometer:
					init.odometer !== null && init.odometer !== undefined
						? kilometersToDisplay(init.odometer, this.settings.distanceUnit())
						: null,
				notes: init.notes ?? '',
			});
		}
		this.emitPayload();
		this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.emitPayload());
	}

	private emitPayload(): void {
		const raw: Record<string, unknown> = this.form.getRawValue() as Record<string, unknown>;
		const dateStr: string = raw['eventDate'] as string;
		const date: Date = dateStr ? new Date(dateStr + 'T12:00:00') : new Date();
		const notes: string | null = (raw['notes'] as string)?.trim() || null;
		const cost: number | null = parseNum(raw['cost'] as number) ?? null;
		const odometer: number | null = formOdometerToKilometers(
			raw['odometer'],
			this.settings.distanceUnit(),
			this.storedOdometerKm
		);
		const category: ExpenseCategory = raw['category'] as ExpenseCategory;
		const payload: EventFormPayload = {
			date,
			odometer,
			notes,
			cost,
			metadata: { category },
		};
		this.payloadChange.emit({ payload, valid: this.form.valid });
	}
}
