"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Props = { groupId: string };

const tabs = [
	{ label: "Expenses", href: "" },
	{ label: "Members", href: "/members" },
	{ label: "Transactions", href: "/transactions" },
	{ label: "Analytics", href: "/analytics" },
];

export default function GroupTabs({ groupId }: Props) {
	const pathname = usePathname();
	const base = `/groups/${groupId}`;

	return (
		<nav aria-label="Group" className="border-border grid grid-cols-2 border-b min-[400px]:flex min-[400px]:flex-wrap">
			{tabs.map((tab) => {
				const href = `${base}${tab.href}`;
				const active = tab.href === "" ? pathname === base : pathname.startsWith(href);

				return (
					<Link
						prefetch={true}
						key={tab.href}
						href={href}
						aria-current={active ? "page" : undefined}
						className={`shrink-0 border-b-2 px-3 py-3 text-sm font-medium transition-colors sm:px-5 ${
							active ? "border-primary text-foreground" : "text-muted-foreground border-transparent"
						}`}
					>
						{tab.label}
					</Link>
				);
			})}
		</nav>
	);
}
