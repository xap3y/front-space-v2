import Surface from "@/components/ui/Surface";

export default function StorageLoading() {
    return (
        <div aria-label="Loading S3 storage" className="animate-pulse space-y-3">
            <div className="h-12 w-64 rounded bg-zinc-900" />
            <Surface className="h-52" />
            <div className="grid gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <Surface className="h-72" />
                <Surface className="h-72" />
            </div>
        </div>
    );
}
