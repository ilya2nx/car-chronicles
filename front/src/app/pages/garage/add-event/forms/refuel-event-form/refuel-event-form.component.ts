import { Component, inject, signal, output, input, OnInit, DestroyRef } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { IonItem, IonLabel, IonList, IonInput, IonTextarea, IonToggle } from '@ionic/angular/standalone';
import type { CarEvent } from '../../../../../models/event.model';
import type { EventFormPayload, EventFormPayloadChange } from '../event-form.payload';
import { formOdometerToKilometers, parseNum } from '../event-form.util';
import { SettingsService } from '../../../../../services/settings.service';
import {
	formatMoney,
	getCurrencySymbol,
	getDistanceUnitLabel,
	kilometersToDisplay,
} from '../../../../../utils/units-format.util';

@Component({
	selector: 'app-refuel-event-form',
	standalone: true,
	imports: [ReactiveFormsModule, IonItem, IonLabel, IonList, IonInput, IonTextarea, IonToggle],
	templateUrl: './refuel-event-form.component.html',
	styleUrls: ['./refuel-event-form.component.scss'],
})
export class RefuelEventFormComponent implements OnInit {
	private readonly fb = inject(FormBuilder);
	private readonly destroyRef = inject(DestroyRef);
	private readonly settings = inject(SettingsService);
	private storedOdometerKm: number | null = null;

	readonly disabled = input<boolean>(false);
	/** При редактировании события заполняет форму значениями события. */
	readonly initialEvent = input<CarEvent | null>(null);
	readonly payloadChange = output<EventFormPayloadChange>();

	form: FormGroup = this.fb.nonNullable.group({
		date: [new Date().toISOString().slice(0, 10), [Validators.required]],
		liters: [null as number | null, [Validators.required, Validators.min(0.01)]],
		pricePerLiter: [null as number | null, [Validators.min(0)]],
		odometer: [null as number | null, [Validators.min(0)]],
		fullTank: [true],
		missedFillUp: [false],
		notes: [''],
	});

	/** Общая сумма (литры × цена за литр), пересчитывается при изменении формы */
	readonly refuelTotal = signal<number | null>(null);

	protected get currencySymbol(): string {
		return getCurrencySymbol(this.settings.currency());
	}

	protected get distanceUnitLabel(): string {
		return getDistanceUnitLabel(this.settings.distanceUnit());
	}

	protected get refuelTotalFormatted(): string {
		const totalAmount: number | null = this.refuelTotal();
		return totalAmount !== null ? formatMoney(totalAmount, this.settings.currency(), 2) : '-';
	}

	public ngOnInit(): void {
		const init: CarEvent | null = this.initialEvent();
		if (init?.eventTypeName === 'refuel') {
			this.storedOdometerKm = init.odometer ?? null;
			this.form.patchValue({
				date: init.date.toISOString().slice(0, 10),
				liters: init.metadata.liters,
				pricePerLiter: init.metadata.pricePerLiter ?? null,
				odometer:
					init.odometer !== null && init.odometer !== undefined
						? kilometersToDisplay(init.odometer, this.settings.distanceUnit())
						: null,
				fullTank: init.metadata.fullTank !== false,
				missedFillUp: init.metadata.missedFillUp === true,
				notes: init.notes ?? '',
			});
		}
		this.updateRefuelTotal();
		this.emitPayload();
		this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
			this.updateRefuelTotal();
			this.emitPayload();
		});
	}

	private updateRefuelTotal(): void {
		const liters = this.form.get('liters')?.value as number | string | null;
		const price = this.form.get('pricePerLiter')?.value as number | string | null;
		const litersValue = parseNum(liters);
		const priceValue = parseNum(price);
		this.refuelTotal.set(litersValue !== undefined && priceValue !== undefined ? litersValue * priceValue : null);
	}

	private emitPayload(): void {
		const raw: Record<string, unknown> = this.form.getRawValue() as Record<string, unknown>;
		const payload: EventFormPayload = this.buildPayload(raw);
		this.payloadChange.emit({ payload, valid: this.form.valid });
	}

	private buildPayload(raw: Record<string, unknown>): EventFormPayload {
		const dateStr: string = raw['date'] as string;
		const date: Date = dateStr ? new Date(dateStr + 'T12:00:00') : new Date();
		const odometer: number | null = formOdometerToKilometers(
			raw['odometer'],
			this.settings.distanceUnit(),
			this.storedOdometerKm
		);
		const notes: string | null = (raw['notes'] as string)?.trim() || null;
		const liters: number | undefined = parseNum(raw['liters'] as number);
		const pricePerLiter: number | undefined = parseNum(raw['pricePerLiter'] as number);
		const cost: number | null = liters !== undefined && pricePerLiter !== undefined ? liters * pricePerLiter : null;
		const fullTank: boolean = raw['fullTank'] === true;
		const missedFillUp: boolean = raw['missedFillUp'] === true;
		return {
			date,
			odometer,
			notes,
			cost,
			metadata: {
				liters: liters ?? 0,
				pricePerLiter: pricePerLiter ?? undefined,
				fullTank,
				missedFillUp,
			},
		};
	}
}
