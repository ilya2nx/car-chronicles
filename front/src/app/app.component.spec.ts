import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { AppComponent } from './app.component';
import { AuthService } from './services/auth.service';
import { EventService } from './services/event.service';
import { JournalStoreService } from './services/journal-store.service';
import { OfflineSyncService } from './services/offline-sync.service';
import { createJournalStoreMock } from './testing/journal-store.mock';
import type { AuthState } from './models/user.model';

describe('AppComponent', () => {
	it('should create the app', async () => {
		const authState$ = new BehaviorSubject<AuthState>({
			user: null,
			isLoading: false,
			error: null,
		});
		await TestBed.configureTestingModule({
			imports: [AppComponent],
			providers: [
				provideRouter([]),
				{ provide: AuthService, useValue: { authState$, userId: null } },
				{
					provide: EventService,
					useValue: { notifyJournalChanged: (): void => undefined, syncQueuedEvent: () => undefined },
				},
				{ provide: JournalStoreService, useValue: createJournalStoreMock() },
				{ provide: OfflineSyncService, useValue: { start: (): void => undefined } },
			],
		}).compileComponents();

		const fixture = TestBed.createComponent(AppComponent);
		const app = fixture.componentInstance;
		expect(app).toBeTruthy();
	});
});
