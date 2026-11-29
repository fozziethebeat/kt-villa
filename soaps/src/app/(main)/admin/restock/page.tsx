import Link from 'next/link'
import prisma from '@/lib/prisma'
import { ensureDefaultSuppliers, getIngredientStockStatus } from '@/lib/suppliers'
import { RestockOrderStatus } from '@/lib/generated/prisma'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
    Plus,
    FileUp,
    ExternalLink,
    ShoppingCart,
    PackageCheck,
    Truck,
    ClipboardList,
    AlertTriangle,
} from 'lucide-react'

function statusBadge(status: RestockOrderStatus) {
    switch (status) {
        case RestockOrderStatus.DRAFT:
            return (
                <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300">
                    Draft
                </Badge>
            )
        case RestockOrderStatus.ORDERED:
            return (
                <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                    <Truck className="w-3 h-3 mr-1" /> Ordered
                </Badge>
            )
        case RestockOrderStatus.RECEIVED:
            return (
                <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                    <PackageCheck className="w-3 h-3 mr-1" /> Received
                </Badge>
            )
        case RestockOrderStatus.CANCELLED:
            return <Badge variant="secondary">Cancelled</Badge>
    }
}

export default async function RestockOrdersPage() {
    const [suppliers, ingredients, orders] = await Promise.all([
        ensureDefaultSuppliers(),
        prisma.ingredient.findMany({
            include: { preferredSupplier: true },
        }),
        prisma.restockOrder.findMany({
            include: {
                supplier: true,
                items: true,
            },
            orderBy: { createdAt: 'desc' },
        }),
    ])

    const lowIngredients = ingredients.filter((ing) => {
        const s = getIngredientStockStatus(ing)
        return s === 'OUT' || s === 'LOW'
    })

    const activeOrders = orders.filter(
        (o) => o.status === RestockOrderStatus.DRAFT || o.status === RestockOrderStatus.ORDERED
    )
    const pastOrders = orders.filter(
        (o) => o.status === RestockOrderStatus.RECEIVED || o.status === RestockOrderStatus.CANCELLED
    )

    return (
        <div className="container mx-auto py-10 px-4 md:px-8 space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-semibold tracking-tight text-brand-warm-brown">
                        Restock Orders
                    </h1>
                    <p className="text-brand-stone mt-2">
                        Draft restock checklists for your primary suppliers, shop on their sites, and import PDF invoices when shipments arrive.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button asChild variant="outline">
                        <Link href="/admin/restock/receive">
                            <FileUp className="mr-2 h-4 w-4" /> Import Invoice PDF
                        </Link>
                    </Button>
                    <Button asChild className="bg-brand-warm-brown hover:bg-brand-warm-brown/90 text-brand-cream">
                        <Link href="/admin/restock/new">
                            <Plus className="mr-2 h-4 w-4" /> New Restock Draft
                        </Link>
                    </Button>
                </div>
            </div>

            {lowIngredients.length > 0 && (
                <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                        <AlertTriangle className="h-5 w-5 text-amber-700 mt-0.5 shrink-0" />
                        <div>
                            <p className="font-medium text-amber-950">
                                {lowIngredients.length} ingredient{lowIngredients.length === 1 ? '' : 's'} low or out of stock
                            </p>
                            <p className="text-xs text-amber-800 mt-0.5">
                                {lowIngredients
                                    .slice(0, 6)
                                    .map((i) => i.name)
                                    .join(', ')}
                                {lowIngredients.length > 6 ? ` + ${lowIngredients.length - 6} more` : ''}
                            </p>
                        </div>
                    </div>
                    <Button asChild size="sm" variant="outline" className="bg-white border-amber-300 hover:bg-amber-100">
                        <Link href="/admin/restock/new">
                            <ShoppingCart className="mr-2 h-3.5 w-3.5" /> Auto-Draft Restock
                        </Link>
                    </Button>
                </div>
            )}

            {/* Primary Suppliers Quick Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {suppliers.map((sup) => {
                    const lowForSupplier = lowIngredients.filter((i) => i.preferredSupplierId === sup.id)
                    return (
                        <div
                            key={sup.id}
                            className="rounded-xl border border-border bg-card p-5 shadow-sm flex flex-col justify-between gap-3"
                        >
                            <div>
                                <div className="flex items-center justify-between gap-2">
                                    <h2 className="font-semibold text-brand-warm-brown">{sup.name}</h2>
                                    {lowForSupplier.length > 0 && (
                                        <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 text-xs">
                                            {lowForSupplier.length} low
                                        </Badge>
                                    )}
                                </div>
                                {sup.notes && (
                                    <p className="text-xs text-muted-foreground mt-1">{sup.notes}</p>
                                )}
                            </div>
                            <div className="flex items-center justify-between pt-2 border-t border-border/60">
                                <a
                                    href={sup.websiteUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs font-medium text-brand-warm-brown hover:underline inline-flex items-center gap-1"
                                >
                                    Visit Website <ExternalLink className="h-3 w-3" />
                                </a>
                                <Link
                                    href={`/admin/restock/new?supplier=${sup.slug}`}
                                    className="text-xs font-medium text-muted-foreground hover:text-foreground"
                                >
                                    Draft Order →
                                </Link>
                            </div>
                        </div>
                    )
                })}
            </div>

            {/* Active Orders */}
            <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-border flex items-center gap-2 bg-brand-cream/50">
                    <ClipboardList className="h-4 w-4 text-brand-warm-brown" />
                    <h2 className="font-semibold text-lg text-brand-warm-brown">Active Drafts &amp; In-Transit Orders</h2>
                    <Badge variant="secondary" className="ml-auto">
                        {activeOrders.length}
                    </Badge>
                </div>

                {activeOrders.length === 0 ? (
                    <div className="p-8 text-center text-sm text-brand-stone">
                        No active restock orders. Click <strong>New Restock Draft</strong> when you&apos;re ready to order supplies.
                    </div>
                ) : (
                    <div className="divide-y divide-border">
                        {activeOrders.map((order) => (
                            <div
                                key={order.id}
                                className="px-6 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-muted/40 transition-colors"
                            >
                                <div className="space-y-1 min-w-0">
                                    <div className="flex items-center gap-2.5 flex-wrap">
                                        <Link
                                            href={`/admin/restock/${order.id}`}
                                            className="font-semibold text-brand-warm-brown hover:underline"
                                        >
                                            {order.supplier.name}
                                        </Link>
                                        {statusBadge(order.status)}
                                        {order.externalOrderNumber && (
                                            <span className="text-xs font-mono text-muted-foreground">
                                                #{order.externalOrderNumber}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                        {order.items.length} item{order.items.length === 1 ? '' : 's'} · Created{' '}
                                        {order.createdAt.toLocaleDateString()}
                                        {order.orderedAt ? ` · Ordered ${order.orderedAt.toLocaleDateString()}` : ''}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    {order.status === RestockOrderStatus.ORDERED && (
                                        <Button asChild size="sm" variant="outline">
                                            <Link href={`/admin/restock/${order.id}/receive`}>
                                                <FileUp className="mr-1.5 h-3.5 w-3.5" /> Upload Invoice
                                            </Link>
                                        </Button>
                                    )}
                                    <Button asChild size="sm" variant="secondary">
                                        <Link href={`/admin/restock/${order.id}`}>
                                            {order.status === RestockOrderStatus.DRAFT ? 'Open Checklist' : 'View Order'}
                                        </Link>
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Completed / Past Orders */}
            {pastOrders.length > 0 && (
                <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                    <div className="px-6 py-4 border-b border-border flex items-center gap-2 bg-brand-cream/30">
                        <PackageCheck className="h-4 w-4 text-brand-warm-brown" />
                        <h2 className="font-semibold text-base text-brand-warm-brown">Past Orders</h2>
                        <Badge variant="secondary" className="ml-auto">
                            {pastOrders.length}
                        </Badge>
                    </div>
                    <div className="divide-y divide-border">
                        {pastOrders.map((order) => (
                            <div
                                key={order.id}
                                className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 hover:bg-muted/40 transition-colors text-sm"
                            >
                                <div className="space-y-0.5">
                                    <div className="flex items-center gap-2">
                                        <Link
                                            href={`/admin/restock/${order.id}`}
                                            className="font-medium hover:underline"
                                        >
                                            {order.supplier.name}
                                        </Link>
                                        {statusBadge(order.status)}
                                        {order.externalOrderNumber && (
                                            <span className="text-xs font-mono text-muted-foreground">
                                                #{order.externalOrderNumber}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                        {order.items.length} item{order.items.length === 1 ? '' : 's'}
                                        {order.receivedAt ? ` · Received ${order.receivedAt.toLocaleDateString()}` : ''}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    {order.invoiceUrl && (
                                        <Button asChild size="sm" variant="ghost">
                                            <a href={order.invoiceUrl} target="_blank" rel="noopener noreferrer">
                                                Invoice PDF <ExternalLink className="ml-1 h-3 w-3" />
                                            </a>
                                        </Button>
                                    )}
                                    <Button asChild size="sm" variant="outline">
                                        <Link href={`/admin/restock/${order.id}`}>Details</Link>
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}
