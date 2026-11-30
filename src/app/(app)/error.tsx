"use client";

export default function WorkspaceError({ reset }: { reset: () => void }) {
	return (
		<div role="alert" className="bg-card mx-auto flex max-w-lg flex-col items-start gap-4 rounded-2xl border p-6">
			<h1 className="text-xl font-semibold">This page could not load</h1>
			<p className="text-muted-foreground text-sm">
				Check your connection and try again. Saved changes stay on this device.
			</p>
			<button onClick={reset} className="min-h-11 rounded-lg bg-indigo-500 px-4 text-sm font-medium text-white">
				Try again
			</button>
		</div>
	);
}
