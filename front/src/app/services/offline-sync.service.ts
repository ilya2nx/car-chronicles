import { Injectable, inject } from '@angular/core';
import { AuthService } from './auth.service';
import { EventService } from './event.service';
import { JournalStoreService } from './journal-store.service';
import { NetworkStatusService } from './network-status.service';
import type { AuthState } from '../models/user.model';
import type { QueuedEventCreate } from '../models/journal-store.model';

@Injectable({ providedIn: 'root' })
export class OfflineSyncService {
	private readonly auth = inject(AuthService);
	private readonly eventService = inject(EventService);
	private readonly journalStore = inject(JournalStoreService);
	private readonly network = inject(NetworkStatusService);

	private started = false;
	private syncing = false;
	private lastUserId: string | null = null;

	public start(): void {
		if (this.started) {
			return;
		}
		this.started = true;
		this.auth.authState$.subscribe((authState: AuthState) => {
			if (authState.isLoading) {
				return;
			}
			const userId: string | null = authState.user?.id ?? null;
			if (this.lastUserId !== null && userId === null) {
				void this.journalStore.clearUser(this.lastUserId);
			}
			this.lastUserId = userId;
			void this.journalStore.refreshPendingCount(userId);
			if (userId !== null) {
				this.eventService.getEventTypes().subscribe();
				void this.syncNow();
			}
		});
		if (typeof window !== 'undefined') {
			window.addEventListener('online', () => {
				void this.syncNow();
			});
			document.addEventListener('visibilitychange', () => {
				if (document.visibilityState === 'visible') {
					void this.syncNow();
				}
			});
		}
	}

	public async syncNow(): Promise<void> {
		if (this.syncing || !this.network.isOnline()) {
			return;
		}
		const userId: string | null = this.auth.userId;
		if (userId === null) {
			return;
		}
		this.syncing = true;
		try {
			const queued: QueuedEventCreate[] = await this.journalStore.listQueue(userId);
			for (const item of queued) {
				if (item.status === 'conflict') {
					continue;
				}
				const result = await new Promise<{ synced: boolean; conflict: boolean; error: string | null }>(
					(resolve) => {
						this.eventService.syncQueuedEvent(item).subscribe({
							next: (syncResult) => resolve(syncResult),
							error: (err: Error) => resolve({ synced: false, conflict: false, error: err.message }),
						});
					}
				);
				if (result.error !== null && !result.conflict) {
					break;
				}
			}
			this.eventService.notifyJournalChanged();
			await this.journalStore.refreshPendingCount(userId);
		} finally {
			this.syncing = false;
		}
	}
}
