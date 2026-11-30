"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Users, Bell, User, RefreshCw } from "lucide-react";

const items = [
	{ href: "/dashboard", label: "Groups", icon: Users },
	{ href: "/notifications", label: "Notifications", icon: Bell },
	{ href: "/sync", label: "Saved changes", icon: RefreshCw },
	{ href: "/profile", label: "Profile", icon: User },
];

export default function WorkspaceNav({ unreadCount }: { unreadCount: number }) {
	const pathname = usePathname();
	return (
		<nav
			aria-label="Main"
			className="workspace-nav fixed inset-x-0 bottom-0 z-30 flex justify-around border-t bg-zinc-950 px-1 sm:inset-x-auto sm:inset-y-0 sm:left-0 sm:w-20 sm:flex-col sm:justify-start sm:gap-2 sm:overflow-y-auto sm:border-t-0 sm:border-r sm:px-2 sm:pt-6 lg:w-60 lg:px-4"
		>
			<Link
				href="/dashboard"
				className="mb-8 hidden min-h-11 items-center justify-center gap-3 font-semibold sm:flex lg:justify-start lg:px-3"
				aria-label="Split home"
			>
				<span className="flex size-10 items-center justify-center rounded-xl bg-indigo-500 text-lg text-white">S</span>
				<span className="hidden text-xl lg:inline">Split</span>
			</Link>
			{items.map(({ href, label, icon: Icon }) => {
				const active = pathname === href || (href === "/dashboard" && /^\/(groups|expenses)\//.test(pathname));
				return (
					<Link
						key={href}
						href={href}
						aria-current={active ? "page" : undefined}
						className={`flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[10px] sm:min-h-14 sm:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-sm ${active ? "bg-indigo-500/10 text-indigo-300" : "text-zinc-400 hover:bg-zinc-900 hover:text-white"}`}
					>
						<span className="relative">
							<Icon size={21} aria-hidden="true" />
							{href === "/notifications" && unreadCount > 0 && (
								<span className="absolute -top-2 -right-2 rounded-full bg-rose-600 px-1 text-[10px] text-white">
									{unreadCount > 9 ? "9+" : unreadCount}
									<span className="sr-only"> unread</span>
								</span>
							)}
						</span>
						<span className="sm:text-[10px] lg:text-sm">{label}</span>
					</Link>
				);
			})}
			<p className="mt-auto hidden px-3 pb-6 text-xs leading-relaxed text-zinc-400 lg:block">
				Shared expenses.
				<br />A little less to keep track of.
			</p>
		</nav>
	);
}
