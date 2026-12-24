import { Component, DestroyRef, OnInit, effect, inject, input, output, signal } from '@angular/core';
import {
	AbstractControl,
	FormBuilder,
	FormGroup,
	ReactiveFormsModule,
	ValidationErrors,
	Validators,
} from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
	IonButton,
	IonIcon,
	IonInput,
	IonItem,
	IonLabel,
	IonList,
	IonTextarea,
	IonToggle,
} from '@ionic/angular/standalone';
import type { CarEvent } from '../../../../../models/event.model';
import type { EventFormPayload, EventFormPayloadChange } from '../event-form.payload';
import { formOdometerToKilometers, parseNum } from '../event-form.util';
import { SettingsService } from '../../../../../services/settings.service';
import {
	formatDistance,
	getCurrencySymbol,
	getDistanceUnitLabel,
	kilometersToDisplay,
} from '../../../../../utils/units-format.util';

function roundMoneyValue(value: number): number {
	return Math.round(value * 100) / 100;
}

function refuelAmountValidator(group: AbstractControl): ValidationErrors | null {
	const pricePerLiter: number | undefined = parseNum(group.get('pricePerLiter')?.value as number | string | null);
	const totalCost: number | undefined = parseNum(group.get('totalCost')?.value as number | string | null);
	const hasPrice: boolean = pricePerLiter !== undefined && pricePerLiter > 0;
	const hasTotal: boolean = totalCost !== undefined && totalCost > 0;
	return hasPrice || hasTotal ? null : { amountRequired: true };
}

@Component({
	selector: 'app-refuel-event-form',
	standalone: true,
	imports: [ReactiveFormsModule, IonItem, IonLabel, IonList, IonInput, IonTextarea, IonToggle, IonButton, IonIcon],
	templateUrl: './refuel-event-form.component.html',
	styleUrls: ['./refuel-event-form.component.scss'],
})
export class RefuelEventFormComponent implements OnInit {
	private readonly fb = inject(FormBuilder);
	private readonly destroyRef = inject(DestroyRef);
	private readonly settings = inject(SettingsService);

	private storedOdometerKm: number | null = null;
	private odometerEditedByUser = false;
	private lastEditedAmountField: 'pricePerLiter' | 'totalCost' = 'pricePerLiter';
	private previousPricePerLiter: number | undefined = undefined;
	private previousTotalCost: number | undefined = undefined;
	private previousOdometerDisplay: number | undefined = undefined;

	readonly disabled = input<boolean>(false);
	/** При редактировании события заполняет форму значениями события. */
	readonly initialEvent = input<CarEvent | null>(null);
	/** Последний известный пробег автомобиля в км для подстановки в новую заправку. */
	readonly suggestedOdometerKm = input<number | null>(null);
	readonly payloadChange = output<EventFormPayloadChange>();

	readonly showExtraFields = signal(false);

	readonly form: FormGroup = this.fb.nonNullable.group(
		{
			date: [new Date().toISOString().slice(0, 10), [Validators.required]],
			liters: [null as number | null, [Validators.required, Validators.min(0.01)]],
			pricePerLiter: [null as number | null, [Validators.min(0.01)]],
			totalCost: [null as number | null, [Validators.min(0.01)]],
			odometer: [null as number | null, [Validators.min(0)]],
			fullTank: [true],
			missedFillUp: [false],
			notes: [''],
		},
		{ validators: [refuelAmountValidator] }
	);

	public constructor() {
		effect(() => {
			const suggestedKm: number | null = this.suggestedOdometerKm();
			if (
				this.initialEvent() === null &&
				!this.odometerEditedByUser &&
				suggestedKm !== null &&
				suggestedKm >= 0
			) {
				this.applyOdometerKm(suggestedKm, true);
			}
		});
	}

	protected get currencySymbol(): string {
		return getCurrencySymbol(this.settings.currency());
	}

	protected get distanceUnitLabel(): string {
		return getDistanceUnitLabel(this.settings.distanceUnit());
	}

	protected get suggestedOdometerLabel(): string | null {
		const suggestedKm: number | null = this.suggestedOdometerKm();
		if (this.initialEvent() !== null || suggestedKm === null || suggestedKm < 0) {
			return null;
		}
		return formatDistance(suggestedKm, this.settings.distanceUnit());
	}

	protected get canRestoreSuggestedOdometer(): boolean {
		const suggestedKm: number | null = this.suggestedOdometerKm();
		if (this.initialEvent() !== null || suggestedKm === null || suggestedKm < 0) {
			return false;
		}
		const suggestedDisplay: number = kilometersToDisplay(suggestedKm, this.settings.distanceUnit());
		const currentDisplay: number | undefined = parseNum(this.form.get('odometer')?.value as number | string | null);
		return currentDisplay !== suggestedDisplay;
	}

	protected get showAmountError(): boolean {
		const priceTouched: boolean = this.form.get('pricePerLiter')?.touched === true;
		const totalTouched: boolean = this.form.get('totalCost')?.touched === true;
		return (priceTouched || totalTouched) && this.form.hasError('amountRequired');
	}

	public ngOnInit(): void {
		const init: CarEvent | null = this.initialEvent();
		if (init?.eventTypeName === 'refuel') {
			this.storedOdometerKm = init.odometer ?? null;
			this.odometerEditedByUser = true;
			const initLiters: number = init.metadata.liters;
			const initPrice: number | null =
				init.metadata.pricePerLiter ??
				(init.cost !== null && init.cost !== undefined && initLiters > 0
					? roundMoneyValue(init.cost / initLiters)
					: null);
			const initTotal: number | null =
				init.cost ?? (initPrice !== null && initLiters > 0 ? roundMoneyValue(initLiters * initPrice) : null);
			const hasMissedFillUp: boolean = init.metadata.missedFillUp === true;
			const initNotes: string = init.notes ?? '';
			if (hasMissedFillUp || initNotes.trim().length > 0) {
				this.showExtraFields.set(true);
			}
			this.form.patchValue(
				{
					date: init.date.toISOString().slice(0, 10),
					liters: initLiters,
					pricePerLiter: initPrice,
					totalCost: initTotal,
					odometer:
						init.odometer !== null && init.odometer !== undefined
							? kilometersToDisplay(init.odometer, this.settings.distanceUnit())
							: null,
					fullTank: init.metadata.fullTank !== false,
					missedFillUp: hasMissedFillUp,
					notes: initNotes,
				},
				{ emitEvent: false }
			);
			this.form.updateValueAndValidity({ emitEvent: false });
		} else {
			const suggestedKm: number | null = this.suggestedOdometerKm();
			if (suggestedKm !== null && suggestedKm >= 0 && !this.odometerEditedByUser) {
				this.applyOdometerKm(suggestedKm, false);
			}
		}

		this.syncAmountsAndEmit();
		this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
			this.onFormValueChanges();
		});
	}

	protected applySuggestedOdometer(): void {
		const suggestedKm: number | null = this.suggestedOdometerKm();
		if (suggestedKm === null || suggestedKm < 0 || this.disabled()) {
			return;
		}
		this.applyOdometerKm(suggestedKm, true);
	}

	protected toggleExtraFields(): void {
		this.showExtraFields.update((current: boolean) => !current);
	}

	private applyOdometerKm(odometerKm: number, shouldEmit: boolean): void {
		this.storedOdometerKm = odometerKm;
		this.odometerEditedByUser = false;
		const displayOdometer: number = kilometersToDisplay(odometerKm, this.settings.distanceUnit());
		this.previousOdometerDisplay = displayOdometer;
		this.form.get('odometer')?.setValue(displayOdometer, { emitEvent: false });
		this.form.updateValueAndValidity({ emitEvent: false });
		if (shouldEmit) {
			this.emitPayload();
		}
	}

	private onFormValueChanges(): void {
		const raw: Record<string, unknown> = this.form.getRawValue() as Record<string, unknown>;
		const currentOdometerDisplay: number | undefined = parseNum(raw['odometer'] as number | string | null);
		if (currentOdometerDisplay !== this.previousOdometerDisplay) {
			this.odometerEditedByUser = true;
			this.storedOdometerKm = null;
			this.previousOdometerDisplay = currentOdometerDisplay;
		}

		const currentPrice: number | undefined = parseNum(raw['pricePerLiter'] as number | string | null);
		const currentTotal: number | undefined = parseNum(raw['totalCost'] as number | string | null);
		if (currentPrice !== this.previousPricePerLiter) {
			this.lastEditedAmountField = 'pricePerLiter';
		} else if (currentTotal !== this.previousTotalCost) {
			this.lastEditedAmountField = 'totalCost';
		}

		this.syncAmountsAndEmit();
	}

	private syncAmountsAndEmit(): void {
		const litersValue: number | undefined = parseNum(this.form.get('liters')?.value as number | string | null);
		const priceValue: number | undefined = parseNum(
			this.form.get('pricePerLiter')?.value as number | string | null
		);
		const totalValue: number | undefined = parseNum(this.form.get('totalCost')?.value as number | string | null);

		if (this.lastEditedAmountField === 'pricePerLiter') {
			if (litersValue !== undefined && litersValue > 0 && priceValue !== undefined && priceValue > 0) {
				const computedTotal: number = roundMoneyValue(litersValue * priceValue);
				this.form.get('totalCost')?.setValue(computedTotal, { emitEvent: false });
			} else if (priceValue === undefined && this.previousPricePerLiter !== undefined) {
				this.form.get('totalCost')?.setValue(null, { emitEvent: false });
			}
		} else {
			if (litersValue !== undefined && litersValue > 0 && totalValue !== undefined && totalValue > 0) {
				const computedPrice: number = roundMoneyValue(totalValue / litersValue);
				this.form.get('pricePerLiter')?.setValue(computedPrice, { emitEvent: false });
			} else if (totalValue === undefined && this.previousTotalCost !== undefined) {
				this.form.get('pricePerLiter')?.setValue(null, { emitEvent: false });
			}
		}

		this.form.updateValueAndValidity({ emitEvent: false });
		this.previousPricePerLiter = parseNum(this.form.get('pricePerLiter')?.value as number | string | null);
		this.previousTotalCost = parseNum(this.form.get('totalCost')?.value as number | string | null);
		this.previousOdometerDisplay = parseNum(this.form.get('odometer')?.value as number | string | null);
		this.emitPayload();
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
		const liters: number | undefined = parseNum(raw['liters'] as number | string | null);
		const rawPrice: number | undefined = parseNum(raw['pricePerLiter'] as number | string | null);
		const rawTotal: number | undefined = parseNum(raw['totalCost'] as number | string | null);

		const resolvedPricePerLiter: number | undefined =
			rawPrice !== undefined && rawPrice > 0
				? roundMoneyValue(rawPrice)
				: liters !== undefined && liters > 0 && rawTotal !== undefined && rawTotal > 0
					? roundMoneyValue(rawTotal / liters)
					: undefined;

		const resolvedCost: number | null =
			rawTotal !== undefined && rawTotal > 0
				? roundMoneyValue(rawTotal)
				: liters !== undefined && liters > 0 && resolvedPricePerLiter !== undefined
					? roundMoneyValue(liters * resolvedPricePerLiter)
					: null;

		const fullTank: boolean = raw['fullTank'] === true;
		const missedFillUp: boolean = raw['missedFillUp'] === true;
		return {
			date,
			odometer,
			notes,
			cost: resolvedCost,
			metadata: {
				liters: liters ?? 0,
				pricePerLiter: resolvedPricePerLiter,
				fullTank,
				missedFillUp,
			},
		};
	}
}
