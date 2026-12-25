import { bootstrapApplication } from '@angular/platform-browser';
import { isDevMode } from '@angular/core';
import { RouteReuseStrategy, provideRouter, withPreloading, PreloadAllModules } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
	car,
	newspaper,
	statsChart,
	person,
	personOutline,
	settingsOutline,
	flashOutline,
	cameraOutline,
	waterOutline,
	constructOutline,
	receiptOutline,
	shareOutline,
	createOutline,
	calendarOutline,
	shieldCheckmarkOutline,
	snowOutline,
	downloadOutline,
	chevronForwardOutline,
	chevronDownOutline,
	chevronUpOutline,
	trashOutline,
	checkmarkCircle,
	addOutline,
	funnelOutline,
	bulbOutline,
	refreshOutline,
	warningOutline,
	informationCircleOutline,
	checkmarkCircleOutline,
	alarmOutline,
	documentTextOutline,
	checkmarkDoneOutline,
	cloudOfflineOutline,
} from 'ionicons/icons';

import { routes } from './app/app.routes';
import { AppComponent } from './app/app.component';
import { SUPABASE_CLIENT, createSupabaseClient } from './app/core/supabase';

addIcons({
	car,
	newspaper,
	statsChart,
	person,
	personOutline,
	settingsOutline,
	flashOutline,
	cameraOutline,
	waterOutline,
	constructOutline,
	receiptOutline,
	shareOutline,
	createOutline,
	calendarOutline,
	shieldCheckmarkOutline,
	snowOutline,
	downloadOutline,
	chevronForwardOutline,
	chevronDownOutline,
	chevronUpOutline,
	trashOutline,
	checkmarkCircle,
	addOutline,
	funnelOutline,
	bulbOutline,
	refreshOutline,
	warningOutline,
	informationCircleOutline,
	checkmarkCircleOutline,
	alarmOutline,
	documentTextOutline,
	checkmarkDoneOutline,
	cloudOfflineOutline,
});

bootstrapApplication(AppComponent, {
	providers: [
		{ provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
		provideIonicAngular({ mode: 'ios' }),
		provideRouter(routes, withPreloading(PreloadAllModules)),
		{ provide: SUPABASE_CLIENT, useFactory: createSupabaseClient },
		provideServiceWorker('ngsw-worker.js', {
			enabled: !isDevMode(),
			registrationStrategy: 'registerWhenStable:30000',
		}),
	],
});
