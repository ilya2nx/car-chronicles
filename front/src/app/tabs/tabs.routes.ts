import { Routes } from '@angular/router';
import { TabsPage } from './tabs.component';

export const routes: Routes = [
	{
		path: '',
		component: TabsPage,
		children: [
			{
				path: 'garage',
				loadComponent: () => import('../pages/garage/garage.component').then((m) => m.GaragePage),
			},
			{
				path: 'garage/car/:id',
				loadComponent: () =>
					import('../pages/garage/car-detail/car-detail.component').then((m) => m.CarDetailPage),
			},
			{
				path: 'garage/add-car',
				loadComponent: () => import('../pages/garage/add-car/add-car.component').then((m) => m.AddCarPage),
			},
			{
				path: 'garage/add-car/:id',
				loadComponent: () => import('../pages/garage/add-car/add-car.component').then((m) => m.AddCarPage),
			},
			{
				path: 'garage/add-event',
				loadComponent: () =>
					import('../pages/garage/add-event/add-event.component').then((m) => m.AddEventPage),
			},
			{
				path: 'feed',
				loadComponent: () => import('../pages/feed/feed.component').then((m) => m.FeedPage),
			},
			{
				path: 'stats',
				loadComponent: () => import('../pages/stats/stats.component').then((m) => m.StatsPage),
			},
			{
				path: 'profile',
				loadComponent: () => import('../pages/profile/profile.component').then((m) => m.ProfilePage),
			},
			{ path: '', redirectTo: 'garage', pathMatch: 'full' },
		],
	},
];
