import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
	IonHeader,
	IonToolbar,
	IonTitle,
	IonContent,
	IonButton,
	IonButtons,
	IonItem,
	IonLabel,
	IonList,
	IonListHeader,
	IonIcon,
	IonInput,
	ModalController,
} from '@ionic/angular/standalone';
import {
	DATE_PRESET_OPTIONS,
	DEFAULT_EVENT_FILTER,
	EVENT_TYPE_FILTER_OPTIONS,
	type EventFilter,
	type EventTypeFilter,
	type FilterPreset,
} from '../../../models/filter.model';
import { FeedFilterService } from '../../../services/feed-filter.service';
import { SettingsService } from '../../../services/settings.service';
import { cloneEventFilter } from '../../../utils/event-filter.util';
import {
	displayDistanceToKilometers,
	getCurrencySymbol,
	getDistanceUnitLabel,
	kilometersToDisplay,
} from '../../../utils/units-format.util';

@Component({
	selector: 'app-feed-filter-modal',
	templateUrl: './feed-filter-modal.component.html',
	styleUrls: ['./feed-filter-modal.component.scss'],
	standalone: true,
	imports: [
		FormsModule,
		IonHeader,
		IonToolbar,
		IonTitle,
		IonContent,
		IonButton,
		IonButtons,
		IonItem,
		IonLabel,
		IonList,
		IonListHeader,
		IonIcon,
		IonInput,
	],
})
export class FeedFilterModalComponent {
	private readonly modalCtrl = inject(ModalController);
	private readonly feedFilterService = inject(FeedFilterService);
	private readonly settings = inject(SettingsService);

	protected readonly typeOptions = EVENT_TYPE_FILTER_OPTIONS;
	protected readonly dateOptions = DATE_PRESET_OPTIONS;

	readonly draft = signal<EventFilter>(cloneEventFilter(this.feedFilterService.filter()));

	protected get currencySymbol(): string {
		return getCurrencySymbol(this.settings.currency());
	}

	protected get distanceUnitLabel(): string {
		return getDistanceUnitLabel(this.settings.distanceUnit());
	}

	protected displayOdometer(kilometers: number | null): string | number {
		if (kilometers === null) {
			return '';
		}
		return kilometersToDisplay(kilometers, this.settings.distanceUnit());
	}

	protected selectEventType(value: EventTypeFilter): void {
		this.draft.update((current) => ({ ...current, eventType: value }));
	}

	protected selectDatePreset(value: FilterPreset): void {
		this.draft.update((current) => ({
			...current,
			datePreset: value,
			dateFrom: value === 'custom' ? current.dateFrom : null,
			dateTo: value === 'custom' ? current.dateTo : null,
		}));
	}

	protected onDateFromChange(value: string): void {
		this.draft.update((current) => ({ ...current, dateFrom: value || null }));
	}

	protected onDateToChange(value: string): void {
		this.draft.update((current) => ({ ...current, dateTo: value || null }));
	}

	protected onOdometerMinChange(rawValue: string): void {
		this.draft.update((current) => ({
			...current,
			odometerMin: this.parseOdometerToKilometers(rawValue),
		}));
	}

	protected onOdometerMaxChange(rawValue: string): void {
		this.draft.update((current) => ({
			...current,
			odometerMax: this.parseOdometerToKilometers(rawValue),
		}));
	}

	protected onCostMinChange(rawValue: string): void {
		this.draft.update((current) => ({
			...current,
			costMin: this.parseOptionalNumber(rawValue),
		}));
	}

	protected onCostMaxChange(rawValue: string): void {
		this.draft.update((current) => ({
			...current,
			costMax: this.parseOptionalNumber(rawValue),
		}));
	}

	protected async onResetAll(): Promise<void> {
		this.draft.set(cloneEventFilter(DEFAULT_EVENT_FILTER));
	}

	protected async onApply(): Promise<void> {
		await this.feedFilterService.applyFilter(this.draft());
		await this.modalCtrl.dismiss();
	}

	/** Закрыть без сохранения - черновик отбрасывается. */
	protected async dismissModal(): Promise<void> {
		await this.modalCtrl.dismiss(undefined, 'cancel');
	}

	private parseOptionalNumber(rawValue: string): number | null {
		const trimmed: string = rawValue.trim();
		if (trimmed === '') {
			return null;
		}
		const parsed: number = Number(trimmed);
		if (Number.isNaN(parsed)) {
			return null;
		}
		return parsed;
	}

	private parseOdometerToKilometers(rawValue: string): number | null {
		const displayValue: number | null = this.parseOptionalNumber(rawValue);
		if (displayValue === null) {
			return null;
		}
		return displayDistanceToKilometers(displayValue, this.settings.distanceUnit());
	}
}
