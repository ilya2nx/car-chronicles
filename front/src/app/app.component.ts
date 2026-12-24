import { Component, inject, AfterViewInit } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';

import { SettingsService } from './services/settings.service';
import { OfflineSyncService } from './services/offline-sync.service';
import { OfflineBannerComponent } from './shared/offline-banner/offline-banner.component';

@Component({
	selector: 'app-root',
	templateUrl: 'app.component.html',
	standalone: true,
	imports: [IonApp, IonRouterOutlet, OfflineBannerComponent],
})
export class AppComponent implements AfterViewInit {
	private readonly settings = inject(SettingsService);
	private readonly offlineSync = inject(OfflineSyncService);

	public ngAfterViewInit(): void {
		this.settings.applyTheme(this.settings.settings().theme);
		this.settings.applyAccentColor(this.settings.settings().accentColor);
		this.offlineSync.start();
	}
}
