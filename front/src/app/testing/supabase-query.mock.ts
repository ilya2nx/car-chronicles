export interface QueryResult {
	data: unknown;
	error: { message: string; code?: string } | null;
}

export interface ThenableQuery extends PromiseLike<QueryResult> {
	select: (...args: unknown[]) => ThenableQuery;
	insert: (...args: unknown[]) => ThenableQuery;
	update: (...args: unknown[]) => ThenableQuery;
	delete: (...args: unknown[]) => ThenableQuery;
	eq: (...args: unknown[]) => ThenableQuery;
	order: (...args: unknown[]) => ThenableQuery;
	single: () => Promise<QueryResult>;
}

export function createThenableQuery(result: QueryResult): ThenableQuery {
	const query: ThenableQuery = {
		select: (): ThenableQuery => query,
		insert: (): ThenableQuery => query,
		update: (): ThenableQuery => query,
		delete: (): ThenableQuery => query,
		eq: (): ThenableQuery => query,
		order: (): ThenableQuery => query,
		single: (): Promise<QueryResult> => Promise.resolve(result),
		then: <TResult1 = QueryResult, TResult2 = never>(
			onFulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
			onRejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
		): PromiseLike<TResult1 | TResult2> => Promise.resolve(result).then(onFulfilled, onRejected),
	};
	return query;
}
