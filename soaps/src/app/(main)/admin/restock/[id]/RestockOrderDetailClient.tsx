'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { RecipeType, RestockOrderStatus } from '@/lib/generated/prisma'
import { buildSupplierItemUrl } from '@/lib/suppliers'
import {
    addRestockDraftItem,
    deleteRestockOrder,
    markRestockOrderStatus,
    removeRestockDraftItem,
    toggleRestockItemChecked,
    updateRestockDraftItemQty,
} from '@/app/actions/restock'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
    ExternalLink,
    Copy,
    Check,
    Truck,
    FileUp,
    Trash2,
    Plus,
    PackageCheck,
    ShoppingBag,
} from 'lucide-react'

interface OrderDetailProps {
    order: {
        id: string
        status: RestockOrderStatus
        externalOrderNumber: string | null
        orderedAt: Date | null
        receivedAt: Date | null
        invoiceUrl: string | null
        notes: string | null
        createdAt: Date
        supplier: {
            id: string
            name: string
            slug: string
            websiteUrl: string
            searchUrlTemplate: string | null
        }
        items: {
            id: string
            ingredientId: string | null
            requestedName: string
            requestedQty: number
            receivedQty: number | null
            rawInvoiceDescription: string | null
            isOneOff: boolean
            checkedInCart: boolean
            ingredient: {
                id: string
                name: string
                quantity: number
                unit: string
                supplierProductUrl: string | null
            } | null
        }[]
    }
    allIngredients: {
        id: string
        name: string
        quantity: number
        unit: string
        defaultRestockQty: number | null
        type: RecipeType
    }[]
}

export function RestockOrderDetailClient({ order, allIngredients }: OrderDetailProps) {
    const router = useRouter()
    const [isPending, startTransition] = useTransition()
    const [copied, setCopied] = useState(false)
    const [orderNum, setOrderNum] = useState(order.externalOrderNumber || '')
    const [notes, setNotes] = useState(order.notes || '')
    const [newIngId, setNewIngId] = useState('')
    const [newQty, setNewQty] = useState('500')

    const isDraft = order.status === RestockOrderStatus.DRAFT
    const isOrdered = order.status === RestockOrderStatus.ORDERED
    const isReceived = order.status === RestockOrderStatus.RECEIVED

    const checkedCount = order.items.filter((i) => i.checkedInCart).length

    const handleCopyList = async () => {
        const lines = [
            `Restock List — ${order.supplier.name} (${order.supplier.websiteUrl})`,
            ...order.items.map((item) => `- ${item.requestedName}: ${item.requestedQty} g`),
        ]
        await navigator.clipboard.writeText(lines.join('\n'))
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
    }

    const handleToggleItem = (itemId: string, checked: boolean) => {
        startTransition(async () => {
            await toggleRestockItemChecked(itemId, checked)
        })
    }

    const handleQtyBlur = (itemId: string, value: string, currentQty: number) => {
        const parsed = parseFloat(value)
        if (Number.isNaN(parsed) || parsed <= 0 || parsed === currentQty) return
        startTransition(async () => {
            await updateRestockDraftItemQty(itemId, parsed)
        })
    }

    const handleRemoveItem = (itemId: string) => {
        startTransition(async () => {
            await removeRestockDraftItem(itemId)
        })
    }

    const handleAddItem = () => {
        const ing = allIngredients.find((i) => i.id === newIngId)
        const qty = parseFloat(newQty)
        if (!ing || Number.isNaN(qty) || qty <= 0) return
        startTransition(async () => {
            await addRestockDraftItem(order.id, {
                ingredientId: ing.id,
                requestedName: ing.name,
                requestedQty: qty,
            })
            setNewIngId('')
        })
    }

    const handleMarkOrdered = () => {
        startTransition(async () => {
            await markRestockOrderStatus(order.id, RestockOrderStatus.ORDERED, {
                externalOrderNumber: orderNum,
                notes,
            })
        })
    }

    const handleDeleteDraft = () => {
        if (!confirm('Delete this restock draft?')) return
        startTransition(async () => {
            const res = await deleteRestockOrder(order.id)
            if (res.success) {
                router.push('/admin/restock')
            }
        })
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <div className="flex items-center gap-3 flex-wrap">
                        <h1 className="text-3xl font-semibold tracking-tight text-brand-warm-brown">
                            {order.supplier.name} Restock
                        </h1>
                        {isDraft && (
                            <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300">
                                Draft Checklist
                            </Badge>
                        )}
                        {isOrdered && (
                            <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                                <Truck className="w-3.5 h-3.5 mr-1" /> Ordered — Awaiting Shipment
                            </Badge>
                        )}
                        {isReceived && (
                            <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                                <PackageCheck className="w-3.5 h-3.5 mr-1" /> Received &amp; Reconciled
                            </Badge>
                        )}
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">
                        Created {new Date(order.createdAt).toLocaleDateString()}
                        {order.orderedAt && ` · Ordered ${new Date(order.orderedAt).toLocaleDateString()}`}
                        {order.receivedAt && ` · Received ${new Date(order.receivedAt).toLocaleDateString()}`}
                        {order.externalOrderNumber && ` · Order #${order.externalOrderNumber}`}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" onClick={handleCopyList}>
                        {copied ? <Check className="mr-1.5 h-4 w-4 text-green-600" /> : <Copy className="mr-1.5 h-4 w-4" />}
                        {copied ? 'Copied!' : 'Copy List'}
                    </Button>
                    <Button asChild variant="outline" size="sm">
                        <a href={order.supplier.websiteUrl} target="_blank" rel="noopener noreferrer">
                            <ShoppingBag className="mr-1.5 h-4 w-4" />
                            Open {order.supplier.name}
                            <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                        </a>
                    </Button>
                    {(isDraft || isOrdered) && (
                        <Button
                            asChild
                            size="sm"
                            className="bg-brand-warm-brown hover:bg-brand-warm-brown/90 text-brand-cream"
                        >
                            <Link href={`/admin/restock/${order.id}/receive`}>
                                <FileUp className="mr-1.5 h-4 w-4" /> Upload Invoice PDF
                            </Link>
                        </Button>
                    )}
                    {order.invoiceUrl && (
                        <Button asChild variant="outline" size="sm">
                            <a href={order.invoiceUrl} target="_blank" rel="noopener noreferrer">
                                View Saved Invoice PDF <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                            </a>
                        </Button>
                    )}
                </div>
            </div>

            {isDraft && (
                <div className="rounded-lg border border-border bg-brand-cream/40 px-4 py-3 text-sm text-brand-warm-brown">
                    <strong>How to shop:</strong> Click any item&apos;s <strong>Find on {order.supplier.name}</strong> link to open it on their website, add it to your cart (plus any extra one-off items you want!), check it off below, and click <strong>Mark as Ordered</strong> once you check out.
                </div>
            )}

            {/* Shopping / Order Items Table */}
            <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-border bg-brand-cream/50 flex items-center justify-between">
                    <h2 className="font-semibold text-lg text-brand-warm-brown">
                        {isReceived ? 'Reconciled Items' : 'Shopping Checklist'}
                    </h2>
                    {isDraft && (
                        <span className="text-xs text-muted-foreground">
                            {checkedCount} / {order.items.length} added to cart
                        </span>
                    )}
                </div>

                <div className="divide-y divide-border text-sm">
                    <div className="grid grid-cols-12 gap-3 px-6 py-2 bg-brand-cream/30 text-xs font-medium text-brand-stone uppercase tracking-wider">
                        {!isReceived && <div className="col-span-1">Cart</div>}
                        <div className={isReceived ? 'col-span-5' : 'col-span-4'}>Item</div>
                        <div className="col-span-3 text-right">Requested</div>
                        <div className="col-span-2 text-right">{isReceived ? 'Received' : 'Shop Link'}</div>
                        <div className="col-span-2 text-right">Status</div>
                    </div>

                    {order.items.map((item) => {
                        const shopUrl = buildSupplierItemUrl(
                            order.supplier,
                            item.requestedName,
                            item.ingredient?.supplierProductUrl
                        )
                        return (
                            <div
                                key={item.id}
                                className={`grid grid-cols-12 gap-3 px-6 py-3.5 items-center ${
                                    isDraft && item.checkedInCart ? 'bg-green-50/40' : ''
                                }`}
                            >
                                {!isReceived && (
                                    <div className="col-span-1">
                                        <input
                                            type="checkbox"
                                            checked={item.checkedInCart}
                                            disabled={isPending || !isDraft}
                                            onChange={(e) => handleToggleItem(item.id, e.target.checked)}
                                            className="h-4 w-4 rounded border-gray-300"
                                            aria-label={`Mark ${item.requestedName} in cart`}
                                        />
                                    </div>
                                )}

                                <div className={`${isReceived ? 'col-span-5' : 'col-span-4'} min-w-0`}>
                                    <div className={`font-medium truncate ${isDraft && item.checkedInCart ? 'line-through text-muted-foreground' : ''}`}>
                                        {item.requestedName}
                                    </div>
                                    {item.rawInvoiceDescription && item.rawInvoiceDescription !== item.requestedName && (
                                        <p className="text-xs text-muted-foreground truncate">
                                            Invoice: {item.rawInvoiceDescription}
                                        </p>
                                    )}
                                    {item.ingredient && (
                                        <p className="text-xs text-muted-foreground">
                                            Current stock: {Math.round(item.ingredient.quantity * 100) / 100} {item.ingredient.unit}
                                        </p>
                                    )}
                                </div>

                                <div className="col-span-3 text-right font-mono">
                                    {isDraft ? (
                                        <div className="inline-flex items-center gap-1 justify-end">
                                            <Input
                                                type="number"
                                                min="1"
                                                step="1"
                                                defaultValue={item.requestedQty}
                                                onBlur={(e) => handleQtyBlur(item.id, e.target.value, item.requestedQty)}
                                                className="h-7 w-20 text-right font-mono text-xs"
                                            />
                                            <span className="text-xs text-muted-foreground">g</span>
                                        </div>
                                    ) : (
                                        <span>{item.isOneOff ? '—' : `${item.requestedQty} g`}</span>
                                    )}
                                </div>

                                <div className="col-span-2 text-right">
                                    {isReceived ? (
                                        <span className="font-mono font-medium text-green-700">
                                            {item.receivedQty !== null ? `+${Math.round(item.receivedQty * 100) / 100} g` : '—'}
                                        </span>
                                    ) : (
                                        <a
                                            href={shopUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 text-xs font-medium text-brand-warm-brown hover:underline"
                                        >
                                            Find Item <ExternalLink className="h-3 w-3" />
                                        </a>
                                    )}
                                </div>

                                <div className="col-span-2 flex items-center justify-end gap-1">
                                    {item.isOneOff && (
                                        <Badge variant="secondary" className="text-[10px]">
                                            One-Off
                                        </Badge>
                                    )}
                                    {isDraft && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="h-7 w-7 text-muted-foreground hover:text-red-600"
                                            onClick={() => handleRemoveItem(item.id)}
                                            disabled={isPending}
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                    )}
                                </div>
                            </div>
                        )
                    })}
                </div>

                {isDraft && (
                    <div className="p-4 border-t border-border bg-muted/20 flex flex-wrap items-center gap-2">
                        <select
                            value={newIngId}
                            onChange={(e) => {
                                setNewIngId(e.target.value)
                                const found = allIngredients.find((i) => i.id === e.target.value)
                                if (found) {
                                    setNewQty(String(found.defaultRestockQty ?? (found.type === RecipeType.BASE ? 1000 : 100)))
                                }
                            }}
                            className="flex h-9 flex-1 min-w-[200px] rounded-md border border-input bg-background px-3 text-sm"
                        >
                            <option value="">+ Add another ingredient to this draft...</option>
                            {allIngredients.map((i) => (
                                <option key={i.id} value={i.id}>
                                    {i.name} ({i.quantity}g)
                                </option>
                            ))}
                        </select>
                        <Input
                            type="number"
                            value={newQty}
                            onChange={(e) => setNewQty(e.target.value)}
                            className="h-9 w-24 text-right font-mono"
                            placeholder="g"
                        />
                        <Button type="button" variant="outline" size="sm" onClick={handleAddItem} disabled={!newIngId || isPending}>
                            <Plus className="h-4 w-4 mr-1" /> Add
                        </Button>
                    </div>
                )}
            </div>

            {/* Finalize Order Section (for DRAFT) */}
            {isDraft && (
                <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-4">
                    <h3 className="font-semibold text-brand-warm-brown">Finished Placing Order on {order.supplier.name}?</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-medium text-muted-foreground mb-1">
                                Supplier Order / Confirmation # (optional)
                            </label>
                            <Input
                                value={orderNum}
                                onChange={(e) => setOrderNum(e.target.value)}
                                placeholder="e.g. BB-123456"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-muted-foreground mb-1">
                                Notes (optional)
                            </label>
                            <Input
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                placeholder="e.g. Also added dried calendula petals"
                            />
                        </div>
                    </div>
                    <div className="flex items-center justify-between pt-2">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-red-600 hover:text-red-700 hover:bg-red-50"
                            onClick={handleDeleteDraft}
                            disabled={isPending}
                        >
                            <Trash2 className="mr-1.5 h-4 w-4" /> Delete Draft
                        </Button>
                        <Button
                            type="button"
                            onClick={handleMarkOrdered}
                            disabled={isPending}
                            className="bg-brand-warm-brown hover:bg-brand-warm-brown/90 text-brand-cream"
                        >
                            <Truck className="mr-2 h-4 w-4" />
                            {isPending ? 'Updating...' : 'Mark as Ordered'}
                        </Button>
                    </div>
                </div>
            )}
        </div>
    )
}
