/**
 * Похоже ли сообщение об ошибке на обрыв сети, а не на ответ сервера.
 */
export function isNetworkFailure(errorMessage: string | null | undefined, isOnline: boolean): boolean {
	if (!isOnline) {
		return true;
	}
	if (errorMessage === null || errorMessage === undefined || errorMessage === '') {
		return false;
	}
	const normalized: string = errorMessage.toLowerCase();
	return (
		normalized.includes('failed to fetch') ||
		normalized.includes('networkerror') ||
		normalized.includes('network request failed') ||
		normalized.includes('load failed') ||
		normalized.includes('err_internet_disconnected') ||
		normalized.includes('err_network') ||
		normalized.includes('err_connection') ||
		normalized.includes('the internet connection appears to be offline')
	);
}
