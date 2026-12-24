import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';

export const routes: Routes = [
	{
		path: 'auth',
		children: [
			{
				path: 'login',
				loadComponent: () => import('./pages/auth/login/login.component').then((m) => m.LoginPage),
			},
			{
				path: 'register',
				loadComponent: () => import('./pages/auth/register/register.component').then((m) => m.RegisterPage),
			},
			{ path: '', redirectTo: 'login', pathMatch: 'full' },
		],
	},
	{
		path: 'tabs',
		canActivate: [authGuard],
		loadChildren: () => import('./tabs/tabs.routes').then((m) => m.routes),
	},
	{
		path: 'settings',
		canActivate: [authGuard],
		loadComponent: () => import('./pages/settings/settings.component').then((m) => m.SettingsPage),
	},
	{ path: '', redirectTo: 'tabs', pathMatch: 'full' },
	{ path: '**', redirectTo: 'tabs', pathMatch: 'full' },
];
