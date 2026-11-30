import Link from "next/link";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ArrowUpRight, Check, Users, Calculator, WifiOff } from "lucide-react";

export default async function HomePage() {
	const session = await auth();
	if (session) redirect("/dashboard");
	return (
		<main id="main-content" tabIndex={-1} className="min-h-dvh bg-zinc-950 text-white outline-none">
			<header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6 sm:px-10">
				<Link href="/" aria-label="Split home" className="flex min-h-11 items-center gap-3 text-xl font-semibold">
					<span className="flex size-10 items-center justify-center rounded-xl bg-indigo-500">S</span>Split
				</Link>
				<Button asChild variant="outline" className="min-h-11">
					<Link href="/login">
						Sign in <ArrowUpRight size={16} />
					</Link>
				</Button>
			</header>
			<section className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-12 sm:px-10 sm:py-20 lg:grid-cols-2 lg:gap-16 lg:py-28">
				<div>
					<p className="mb-5 text-xs font-medium tracking-[0.2em] text-indigo-300 uppercase">
						Trips. Flatmates. Everyday plans.
					</p>
					<h1 className="text-4xl leading-[1.1] font-semibold tracking-tight sm:text-6xl">
						Split the bill.
						<br />
						<span className="text-indigo-400">Not the friendship.</span>
					</h1>
					<p className="mt-6 max-w-md text-base leading-relaxed text-zinc-400 sm:text-lg">
						One place for shared expenses, clear balances, and settling up. From the first coffee to the trip home.
					</p>
					<Button asChild size="lg" className="mt-8 min-h-12 bg-indigo-500 px-6 text-white hover:bg-indigo-600">
						<Link href="/login">
							Get started free <ArrowUpRight size={18} />
						</Link>
					</Button>
					<p className="mt-4 text-xs text-zinc-400">Sign in with Google · No credit card needed</p>
				</div>
				<div
					aria-label="Example group preview"
					className="min-w-0 rounded-3xl border border-zinc-800 bg-zinc-900/60 p-4 shadow-2xl sm:p-7"
				>
					<div className="mb-6 flex items-center gap-3">
						<span
							className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/20 text-xl"
							aria-hidden="true"
						>
							🏖️
						</span>
						<div>
							<h2 className="font-semibold">The Goa weekend</h2>
							<p className="text-xs text-zinc-400">4 friends · Example group</p>
						</div>
					</div>
					<div className="mb-5 rounded-2xl border border-indigo-400/20 bg-indigo-500/10 p-5">
						<p className="text-sm text-indigo-200">Your balance</p>
						<p className="mt-1 text-3xl font-semibold text-white tabular-nums">+₹1,240.00</p>
						<p className="mt-1 text-xs text-indigo-200">You're owed across this group</p>
					</div>
					{[
						{ title: "Hotel booking", sub: "You paid · Split equally", amount: "₹4,960.00", icon: "🏨" },
						{ title: "Dinner by the beach", sub: "Priya paid · Split equally", amount: "₹1,520.00", icon: "🍕" },
					].map((item) => (
						<div key={item.title} className="flex flex-wrap items-center gap-3 border-b border-zinc-800 py-4">
							<span aria-hidden="true" className="text-xl">
								{item.icon}
							</span>
							<div className="min-w-0 flex-1">
								<p className="text-sm font-medium">{item.title}</p>
								<p className="mt-1 text-xs text-zinc-400">{item.sub}</p>
							</div>
							<p className="text-sm font-medium tabular-nums">{item.amount}</p>
						</div>
					))}
					<p className="mt-5 flex items-center gap-2 text-xs text-zinc-400">
						<Check size={16} className="text-emerald-400" />
						Arjun settled up · ₹560.00
					</p>
				</div>
			</section>
			<section aria-label="Features" className="mx-auto grid max-w-7xl gap-4 px-6 pb-16 sm:px-10 md:grid-cols-3">
				{[
					{
						icon: Calculator,
						title: "Your split, your way",
						text: "Equal, percentage, or exact amounts. See each person's share as you type.",
					},
					{
						icon: Users,
						title: "Less mental accounting",
						text: "Keep expenses together and see who owes whom in every group.",
					},
					{
						icon: WifiOff,
						title: "Keep going offline",
						text: "Save changes from loaded screens. Reconnect to sync or load account pages.",
					},
				].map(({ icon: Icon, title, text }) => (
					<article key={title} className="rounded-2xl border border-zinc-800 p-6">
						<Icon size={22} className="mb-5 text-indigo-400" aria-hidden="true" />
						<h2 className="font-medium">{title}</h2>
						<p className="mt-2 text-sm leading-relaxed text-zinc-400">{text}</p>
					</article>
				))}
			</section>
			<footer className="border-t border-zinc-800 px-6 py-6 text-center text-xs text-zinc-400">
				Split · More time together. Less time doing the maths.
			</footer>
		</main>
	);
}
