import { auth } from "@/auth";
import { redirect } from "next/navigation";
import WorkspaceNav from "@/components/workspace-nav";
import { Suspense } from "react";
import { getUnreadCountCache } from "@/lib/cache/groups";
import OfflineProvider from "@/components/offline-provider";
import FunkyLoader from "@/components/funky-loader";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
	const session = await auth();
	if (!session?.user?.id) redirect("/login");

	const unreadCount = await getUnreadCountCache(session.user.id);

	return (
		<OfflineProvider key={session.user.id} ownerId={session.user.id}>
			<div className="mx-auto min-h-dvh w-full max-w-[1680px] sm:pl-20 lg:pl-60">
				<main
					id="main-content"
					tabIndex={-1}
					className="min-w-0 px-0 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] outline-none sm:px-4 sm:pb-8 lg:px-8 lg:pt-10"
				>
					<Suspense fallback={<FunkyLoader />}>{children}</Suspense>
				</main>
				<WorkspaceNav unreadCount={unreadCount} />
			</div>
		</OfflineProvider>
	);
}
