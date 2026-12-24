import { Component, inject, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
	ActionSheetController,
	AlertController,
	IonCard,
	IonCardHeader,
	IonCardContent,
	IonIcon,
	IonImg,
} from '@ionic/angular/standalone';
import type { CarEvent } from '../../models/event.model';
import { SettingsService } from '../../services/settings.service';
import { formatMoney } from '../../utils/units-format.util';
import {
	getEventIcon,
	getEventDescription,
	getEventImageUrl,
	getEventOdometerLabel,
	getEventCardDateTime,
} from './event-card.util';

@Component({
	selector: 'app-event-card',
	templateUrl: './event-card.component.html',
	styleUrls: ['./event-card.component.scss'],
	standalone: true,
	imports: [DatePipe, RouterLink, IonCard, IonCardHeader, IonCardContent, IonIcon, IonImg],
})
export class EventCardComponent {
	private readonly actionSheetCtrl = inject(ActionSheetController);
	private readonly alertCtrl = inject(AlertController);
	private readonly settings = inject(SettingsService);

	/** Событие для отображения. */
	readonly event = input.required<CarEvent>();

	/** Показывать ссылку на автомобиль (для глобальной ленты). */
	readonly showCarLink = input<boolean>(false);

	/** Краткое описание автомобиля, если showCarLink (например "Toyota Camry 2020"). */
	readonly carLabel = input<string | null>(null);

	/** Долгое нажатие: меню редактирования / удаления. */
	readonly menuActionsEnabled = input<boolean>(true);

	readonly editRequested = output<CarEvent>();
	readonly deleteRequested = output<CarEvent>();

	private longPressTimer: ReturnType<typeof setTimeout> | null = null;
	private pointerStartX = 0;
	private pointerStartY = 0;
	private readonly longPressDelayMs = 500;
	private longPressConsumedClick = false;

	protected getIcon(ev: CarEvent): string {
		return getEventIcon(ev.eventTypeName) + '-outline';
	}

	protected getDescription(ev: CarEvent): string {
		return getEventDescription(ev);
	}

	protected getImageUrl(ev: CarEvent): string | null {
		return getEventImageUrl(ev);
	}

	protected hasCost(ev: CarEvent): boolean {
		return typeof ev.cost === 'number' && ev.cost > 0;
	}

	protected formatCost(cost: number): string {
		return formatMoney(cost, this.settings.currency(), 2);
	}

	protected formattedOdometer(ev: CarEvent): string | null {
		return getEventOdometerLabel(ev, this.settings.distanceUnit());
	}

	protected eventCardDateTime(ev: CarEvent): Date {
		return getEventCardDateTime(ev.date, ev.createdAt);
	}

	protected syncLabel(ev: CarEvent): string | null {
		if (ev.syncStatus === 'pending') {
			return 'Ожидает отправки';
		}
		if (ev.syncStatus === 'conflict') {
			return 'Конфликт';
		}
		return null;
	}

	protected onCardPointerDown(ev: PointerEvent): void {
		if (!this.menuActionsEnabled()) {
			return;
		}
		this.pointerStartX = ev.clientX;
		this.pointerStartY = ev.clientY;
		this.clearLongPressTimer();
		this.longPressTimer = setTimeout(() => {
			this.longPressTimer = null;
			this.longPressConsumedClick = true;
			void this.presentEventMenu();
		}, this.longPressDelayMs);
	}

	protected onCardPointerMove(ev: PointerEvent): void {
		if (this.longPressTimer === null) {
			return;
		}
		const dx: number = Math.abs(ev.clientX - this.pointerStartX);
		const dy: number = Math.abs(ev.clientY - this.pointerStartY);
		if (dx > 12 || dy > 12) {
			this.clearLongPressTimer();
		}
	}

	protected onCardPointerUp(): void {
		this.clearLongPressTimer();
	}

	protected onLinkClick(ev: Event): void {
		if (this.longPressConsumedClick) {
			ev.preventDefault();
			ev.stopPropagation();
			queueMicrotask(() => {
				this.longPressConsumedClick = false;
			});
		}
	}

	protected async presentEventMenu(): Promise<void> {
		const ev: CarEvent = this.event();
		const sheet = await this.actionSheetCtrl.create({
			header: 'Событие',
			buttons: [
				{
					text: 'Редактировать',
					handler: () => {
						this.editRequested.emit(ev);
					},
				},
				{
					text: 'Удалить',
					role: 'destructive',
					handler: () => {
						void this.confirmDelete(ev);
					},
				},
				{
					text: 'Отмена',
					role: 'cancel',
				},
			],
		});
		await sheet.present();
	}

	private async confirmDelete(ev: CarEvent): Promise<void> {
		const alert = await this.alertCtrl.create({
			header: 'Удалить событие?',
			message: 'Действие нельзя отменить.',
			buttons: [
				{ text: 'Отмена', role: 'cancel' },
				{
					text: 'Удалить',
					role: 'destructive',
					handler: () => {
						this.deleteRequested.emit(ev);
					},
				},
			],
		});
		await alert.present();
	}

	private clearLongPressTimer(): void {
		if (this.longPressTimer !== null) {
			clearTimeout(this.longPressTimer);
			this.longPressTimer = null;
		}
	}
}
