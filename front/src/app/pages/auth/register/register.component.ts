import { Component, DestroyRef, inject, signal } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
	IonHeader,
	IonToolbar,
	IonTitle,
	IonContent,
	IonButton,
	IonItem,
	IonLabel,
	IonList,
	IonInput,
} from '@ionic/angular/standalone';
import { AuthService } from '../../../services/auth.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

@Component({
	selector: 'app-register',
	templateUrl: './register.component.html',
	styleUrls: ['./register.component.scss'],
	standalone: true,
	imports: [
		ReactiveFormsModule,
		RouterLink,
		IonHeader,
		IonToolbar,
		IonTitle,
		IonContent,
		IonButton,
		IonInput,
		IonItem,
		IonLabel,
		IonList,
	],
})
export class RegisterPage {
	private readonly auth = inject(AuthService);
	private readonly router = inject(Router);
	private readonly fb = inject(FormBuilder);
	private readonly destroyRef = inject(DestroyRef);

	readonly isLoading = signal(false);
	readonly errorMessage = signal<string | null>(null);

	readonly form = this.fb.nonNullable.group({
		fullName: [''],
		email: ['', [Validators.required, Validators.email]],
		password: ['', [Validators.required, Validators.minLength(6)]],
	});

	protected get isFormInvalid(): boolean {
		return this.form.invalid || this.isLoading();
	}

	constructor() {
		this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
			this.errorMessage.set(null);
		});
	}

	protected onSubmit(): void {
		if (this.form.invalid || this.isLoading()) return;

		const { fullName, email, password } = this.form.getRawValue();
		this.isLoading.set(true);
		this.errorMessage.set(null);

		this.auth
			.signUp(email, password, fullName || undefined)
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: ({ error }) => {
					this.isLoading.set(false);
					if (error) {
						this.errorMessage.set(error);
					} else {
						this.router.navigate(['/tabs']);
					}
				},
				error: (err: Error) => {
					this.isLoading.set(false);
					this.errorMessage.set(err.message ?? 'Ошибка регистрации');
				},
			});
	}
}
