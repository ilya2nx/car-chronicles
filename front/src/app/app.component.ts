import { Component, inject, AfterViewInit } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';

import { SettingsService } from './services/settings.service';

@Component({
	selector: 'app-root',
	templateUrl: 'app.component.html',
	standalone: true,
	imports: [IonApp, IonRouterOutlet],
})
export class AppComponent implements AfterViewInit {
	private readonly settings = inject(SettingsService);

	public ngAfterViewInit(): void {
		this.settings.applyTheme(this.settings.settings().theme);
		this.settings.applyAccentColor(this.settings.settings().accentColor);
	}
}
