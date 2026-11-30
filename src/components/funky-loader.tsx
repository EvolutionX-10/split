export default function FunkyLoader() {
	return (
		<div role="status" className="mx-auto flex min-h-64 w-full max-w-4xl flex-col gap-4 p-6">
			<p className="text-muted-foreground text-sm">Loading your workspace…</p>
			<div aria-hidden="true" className="bg-muted h-8 w-40 rounded-lg" />
			<div aria-hidden="true" className="grid gap-4 sm:grid-cols-2">
				{[1, 2, 3, 4].map((i) => (
					<div key={i} className="bg-card h-24 rounded-2xl border" />
				))}
			</div>
		</div>
	);
}
