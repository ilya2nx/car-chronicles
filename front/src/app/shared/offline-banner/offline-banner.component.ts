import { Component, computed, effect, inject } from '@angular/core';
import { IonIcon } from '@ionic/angular/standalone';
import { JournalStoreService } from '../../services/journal-store.service';
import { NetworkStatusService } from '../../services/network-status.service';

@Component({
	selector: 'app-offline-banner',
	standalone: true,
	imports: [IonIcon],
	templateUrl: './offline-banner.component.html',
	styleUrls: ['./offline-banner.component.scss'],
})
export class OfflineBannerComponent {
	private readonly network = inject(NetworkStatusService);
	private readonly journalStore = inject(JournalStoreService);

	protected readonly isOnline = this.network.isOnline;
	protected readonly pendingCount = this.journalStore.pendingCount;
	protected readonly conflictNotice = this.journalStore.conflictNotice;

	protected readonly visible = computed(
		() => !this.isOnline() || this.pendingCount() > 0 || this.conflictNotice() !== null
	);

	protected readonly message = computed((): string => {
		const conflict: string | null = this.conflictNotice();
		if (conflict !== null) {
			return conflict;
		}
		const pending: number = this.pendingCount();
		if (!this.isOnline() && pending > 0) {
			return `Нет сети · ${pending} не отправлено`;
		}
		if (!this.isOnline()) {
			return 'Нет сети. Журнал открыт из сохранённой копии.';
		}
		if (pending === 1) {
			return '1 запись ожидает отправки';
		}
		return `${pending} записи ожидают отправки`;
	});

	public constructor() {
		effect(() => {
			const ionApp: HTMLElement | null = document.querySelector('ion-app');
			if (ionApp === null) {
				return;
			}
			ionApp.classList.toggle('offline-banner-visible', this.visible());
		});
	}

	protected dismissConflict(): void {
		this.journalStore.conflictNotice.set(null);
	}
}
