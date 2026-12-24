import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
	AbstractControl,
	FormBuilder,
	FormGroup,
	ReactiveFormsModule,
	ValidationErrors,
	Validators,
} from '@angular/forms';
import {
	AlertController,
	IonButton,
	IonButtons,
	IonContent,
	IonHeader,
	IonInput,
	IonItem,
	IonLabel,
	IonList,
	IonSelect,
	IonSelectOption,
	IonTitle,
	IonToolbar,
	ModalController,
} from '@ionic/angular/standalone';
import { finalize } from 'rxjs/operators';
import type { CarReminder, CreateReminderDto, ReminderKind } from '../../../models/reminder.model';
import { ReminderService } from '../../../services/reminder.service';
import { SettingsService } from '../../../services/settings.service';
import {
	displayDistanceToKilometers,
	getDistanceUnitLabel,
	kilometersToDisplay,
} from '../../../utils/units-format.util';
import { parseNum } from '../add-event/forms/event-form.util';
import { REMINDER_KIND_LABELS } from '../../../utils/reminder.util';

function reminderDueValidator(group: AbstractControl): ValidationErrors | null {
	const dueDate: string = String(group.get('dueDate')?.value ?? '').trim();
	const dueOdometer: number | undefined = parseNum(group.get('dueOdometer')?.value as number | string | null);
	const repeatMonths: number | undefined = parseNum(group.get('repeatMonths')?.value as number | string | null);
	const repeatKm: number | undefined = parseNum(group.get('repeatKm')?.value as number | string | null);
	const errors: ValidationErrors = {};

	if (dueDate === '' && dueOdometer === undefined) {
		errors['dueRequired'] = true;
	}
	if (repeatMonths !== undefined && dueDate === '') {
		errors['repeatMonthsNeedDate'] = true;
	}
	if (repeatKm !== undefined && dueOdometer === undefined) {
		errors['repeatKmNeedOdometer'] = true;
	}
	return Object.keys(errors).length > 0 ? errors : null;
}

@Component({
	selector: 'app-reminder-form',
	templateUrl: './reminder-form.component.html',
	styleUrls: ['./reminder-form.component.scss'],
	standalone: true,
	imports: [
		ReactiveFormsModule,
		IonHeader,
		IonToolbar,
		IonTitle,
		IonButtons,
		IonButton,
		IonContent,
		IonList,
		IonItem,
		IonLabel,
		IonInput,
		IonSelect,
		IonSelectOption,
	],
})
export class ReminderFormPage implements OnInit {
	private readonly fb = inject(FormBuilder);
	private readonly reminderService = inject(ReminderService);
	private readonly settings = inject(SettingsService);
	private readonly modalCtrl = inject(ModalController);
	private readonly alertCtrl = inject(AlertController);
	private readonly destroyRef = inject(DestroyRef);

	private storedDueOdometerKm: number | null = null;
	private storedRepeatKm: number | null = null;
	private carId = '';
	private editingReminder: CarReminder | null = null;

	readonly isSaving = signal(false);
	readonly errorMessage = signal<string | null>(null);
	readonly kindOptions: { value: ReminderKind; label: string }[] = [
		{ value: 'work', label: REMINDER_KIND_LABELS.work },
		{ value: 'document', label: REMINDER_KIND_LABELS.document },
	];

	readonly form: FormGroup = this.fb.nonNullable.group(
		{
			title: ['', [Validators.required, Validators.maxLength(80)]],
			kind: ['work' as ReminderKind, [Validators.required]],
			dueDate: [''],
			dueOdometer: [null as number | null, [Validators.min(0)]],
			repeatMonths: [null as number | null, [Validators.min(1)]],
			repeatKm: [null as number | null, [Validators.min(1)]],
		},
		{ validators: [reminderDueValidator] }
	);

	protected get distanceUnitLabel(): string {
		return getDistanceUnitLabel(this.settings.distanceUnit());
	}

	protected get isEditMode(): boolean {
		return this.editingReminder !== null;
	}

	protected get canSubmit(): boolean {
		return this.form.valid && !this.isSaving();
	}

	public ngOnInit(): void {
		const modalCarId: unknown = (this as Record<string, unknown>)['vehicleId'];
		if (typeof modalCarId === 'string') {
			this.carId = modalCarId;
		}
		const reminderRaw: unknown = (this as Record<string, unknown>)['editReminder'];
		if (reminderRaw !== null && typeof reminderRaw === 'object' && 'id' in reminderRaw && 'carId' in reminderRaw) {
			this.editingReminder = reminderRaw as CarReminder;
			this.carId = this.editingReminder.carId;
			this.fillForm(this.editingReminder);
		}
		this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
			this.errorMessage.set(null);
		});
	}

	protected dismissModal(): void {
		void this.modalCtrl.dismiss(null, 'cancel');
	}

	protected onSubmit(): void {
		if (!this.canSubmit || this.carId === '') {
			this.form.markAllAsTouched();
			return;
		}
		const dto: CreateReminderDto | null = this.buildDto();
		if (dto === null) {
			return;
		}
		this.isSaving.set(true);
		const request$ = this.editingReminder
			? this.reminderService.updateReminder(this.editingReminder.id, dto)
			: this.reminderService.createReminder(dto);
		request$
			.pipe(
				finalize(() => this.isSaving.set(false)),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe({
				next: ({ data, error }) => {
					if (error !== null || data === null) {
						this.errorMessage.set(error ?? 'Не удалось сохранить срок');
						return;
					}
					void this.modalCtrl.dismiss({ carId: this.carId }, 'saved');
				},
				error: (err: Error) => {
					this.errorMessage.set(err.message ?? 'Не удалось сохранить срок');
				},
			});
	}

	protected async confirmDelete(): Promise<void> {
		if (this.editingReminder === null) {
			return;
		}
		const alert = await this.alertCtrl.create({
			header: 'Удалить срок?',
			message: 'Срок пропадёт из списка и с карточки в гараже.',
			buttons: [
				{ text: 'Отмена', role: 'cancel' },
				{
					text: 'Удалить',
					role: 'destructive',
					handler: () => {
						this.deleteReminder();
					},
				},
			],
		});
		await alert.present();
	}

	private fillForm(reminder: CarReminder): void {
		this.storedDueOdometerKm = reminder.dueOdometer;
		this.storedRepeatKm = reminder.repeatKm;
		this.form.patchValue({
			title: reminder.title,
			kind: reminder.kind,
			dueDate: reminder.dueDate ?? '',
			dueOdometer:
				reminder.dueOdometer !== null
					? kilometersToDisplay(reminder.dueOdometer, this.settings.distanceUnit())
					: null,
			repeatMonths: reminder.repeatMonths,
			repeatKm:
				reminder.repeatKm !== null
					? kilometersToDisplay(reminder.repeatKm, this.settings.distanceUnit())
					: null,
		});
	}

	private buildDto(): CreateReminderDto | null {
		const raw: Record<string, unknown> = this.form.getRawValue() as Record<string, unknown>;
		const title: string = String(raw['title'] ?? '').trim();
		const dueDateRaw: string = String(raw['dueDate'] ?? '').trim();
		const dueOdometerDisplay: number | undefined = parseNum(raw['dueOdometer'] as number | string | null);
		const repeatKmDisplay: number | undefined = parseNum(raw['repeatKm'] as number | string | null);
		const repeatMonths: number | undefined = parseNum(raw['repeatMonths'] as number | string | null);

		return {
			carId: this.carId,
			title,
			kind: raw['kind'] as ReminderKind,
			dueDate: dueDateRaw === '' ? null : dueDateRaw,
			dueOdometer:
				dueOdometerDisplay === undefined
					? null
					: displayDistanceToKilometers(
							dueOdometerDisplay,
							this.settings.distanceUnit(),
							this.storedDueOdometerKm
						),
			repeatMonths: repeatMonths ?? null,
			repeatKm:
				repeatKmDisplay === undefined
					? null
					: displayDistanceToKilometers(repeatKmDisplay, this.settings.distanceUnit(), this.storedRepeatKm),
		};
	}

	private deleteReminder(): void {
		if (this.editingReminder === null) {
			return;
		}
		this.isSaving.set(true);
		this.reminderService
			.deleteReminder(this.editingReminder.id)
			.pipe(
				finalize(() => this.isSaving.set(false)),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe({
				next: ({ error }) => {
					if (error !== null) {
						this.errorMessage.set(error);
						return;
					}
					void this.modalCtrl.dismiss({ carId: this.carId }, 'saved');
				},
				error: (err: Error) => {
					this.errorMessage.set(err.message ?? 'Не удалось удалить срок');
				},
			});
	}
}
