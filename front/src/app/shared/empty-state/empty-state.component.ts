import { Component, input } from '@angular/core';
import { IonIcon } from '@ionic/angular/standalone';

@Component({
	selector: 'app-empty-state',
	templateUrl: './empty-state.component.html',
	styleUrls: ['./empty-state.component.scss'],
	standalone: true,
	imports: [IonIcon],
})
export class EmptyStateComponent {
	/** Имя заранее зарегистрированной иконки Ionicons. */
	readonly iconName = input.required<string>();

	/** Короткий заголовок пустого состояния. */
	readonly title = input.required<string>();

	/** Дополнительное пояснение для пользователя. */
	readonly description = input<string | null>(null);

	/** Компактный вариант для вложенных секций, например внутри карточки или блока. */
	readonly compact = input<boolean>(false);
}
