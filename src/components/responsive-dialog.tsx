"use client";

import { Dialog as Primitive } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

// One mounted dialog at every width keeps drafts and focus intact on resize.
export const Drawer = Primitive.Root;
export const DrawerTrigger = Primitive.Trigger;
export const DrawerTitle = Primitive.Title;
export function DrawerHeader(props: React.ComponentProps<"div">) {
	return <div {...props} className={cn("mb-5 pr-10 text-lg font-semibold break-words", props.className)} />;
}
export function DrawerContent({ children, className, ...props }: React.ComponentProps<typeof Primitive.Content>) {
	return (
		<Primitive.Portal>
			<Primitive.Overlay className="fixed inset-0 z-50 bg-black/70" />
			<Primitive.Content
				aria-describedby={undefined}
				{...props}
				className={cn(
					"responsive-dialog bg-popover fixed z-50 overflow-y-auto overscroll-contain rounded-t-2xl border p-6 shadow-xl outline-none sm:rounded-2xl",
					className,
				)}
			>
				{children}
				<Primitive.Close
					aria-label="Close dialog"
					className="hover:bg-muted absolute top-3 right-3 flex size-11 items-center justify-center rounded-lg"
				>
					<X size={20} />
				</Primitive.Close>
			</Primitive.Content>
		</Primitive.Portal>
	);
}
