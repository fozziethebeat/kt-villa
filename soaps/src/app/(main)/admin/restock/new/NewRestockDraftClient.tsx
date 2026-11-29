'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { RecipeType } from '@/lib/generated/prisma'
import { getIngredientStockStatus, isInfiniteIngredient } from '@/lib/suppliers'
import { createRestockDrafts, DraftOrderInput } from '@/app/actions/restock'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Plus, Trash2, ShoppingCart, AlertTriangle } from 'lucide-react'

interface SupplierItem {
    id: string
    name: string
    slug: string
    websiteUrl: string
}

interface IngredientItem {
    id: string
    name: string
    quantity: number
    unit: string
    type: RecipeType
    reorderThreshold: number | null
    defaultRestockQty: number | null
    preferredSupplierId: string | null
}

interface DraftRow {
    key: string
    included: boolean
    ingredientId: string | null
    name: string
    currentQty: number | null
    status: 'OUT' | 'LOW' | 'OK' | 'CUSTOM'
    supplierId: string
    requestedQty: number
}

function defaultSupplierIdForIngredient(
    ing: IngredientItem,
    suppliers: SupplierItem[],
    initialSupplierSlug?: string
): string {
    if (ing.preferredSupplierId) return ing.preferredSupplierId
    if (initialSupplierSlug) {
        const match = suppliers.find((s) => s.slug === initialSupplierSlug)
        if (match) return match.id
    }
    // Helpful heuristic based on the user's three primary suppliers
    const lower = ing.name.toLowerCase()
    if (ing.type === RecipeType.BASE) {
        const cc = suppliers.find((s) => s.slug === 'crafters-choice')
        if (cc) return cc.id
    } else if (lower.includes('essential oil') || lower.includes('absolute') || lower.includes('co2') || lower.includes('oleoresin')) {
        const eb = suppliers.find((s) => s.slug === 'eden-botanicals')
        if (eb) return eb.id
    } else {
        const bb = suppliers.find((s) => s.slug === 'bramble-berry')
        if (bb) return bb.id
    }
    return suppliers[0]?.id || ''
}

export function NewRestockDraftClient({
    suppliers,
    ingredients,
    initialSupplierSlug,
}: {
    suppliers: SupplierItem[]
    ingredients: IngredientItem[]
    initialSupplierSlug?: string
}) {
    const router = useRouter()
    const [isPending, startTransition] = useTransition()
    const [error, setError] = useState<string | null>(null)

    const initialRows: DraftRow[] = useMemo(() => {
        const targetSupplier = initialSupplierSlug
            ? suppliers.find((s) => s.slug === initialSupplierSlug)
            : null

        return ingredients
            .filter((ing) => !isInfiniteIngredient(ing.name))
            .filter((ing) => {
                const status = getIngredientStockStatus(ing)
                if (status !== 'OUT' && status !== 'LOW') return false
                if (targetSupplier && ing.preferredSupplierId && ing.preferredSupplierId !== targetSupplier.id) {
                    return false
                }
                return true
            })
            .map((ing) => {
                const status = getIngredientStockStatus(ing)
                return {
                    key: ing.id,
                    included: true,
                    ingredientId: ing.id,
                    name: ing.name,
                    currentQty: ing.quantity,
                    status: status === 'OUT' ? 'OUT' : 'LOW',
                    supplierId: defaultSupplierIdForIngredient(ing, suppliers, initialSupplierSlug),
                    requestedQty: ing.defaultRestockQty ?? (ing.type === RecipeType.BASE ? 1000 : 100),
                }
            })
    }, [ingredients, suppliers, initialSupplierSlug])

    const [rows, setRows] = useState<DraftRow[]>(initialRows)
    const [addIngredientId, setAddIngredientId] = useState('')
    const [customName, setCustomName] = useState('')
    const [customQty, setCustomQty] = useState('500')
    const [customSupplierId, setCustomSupplierId] = useState(
        suppliers.find((s) => s.slug === initialSupplierSlug)?.id || suppliers[0]?.id || ''
    )

    const availableToAdd = useMemo(() => {
        const existingIds = new Set(rows.map((r) => r.ingredientId).filter(Boolean))
        return ingredients.filter((i) => !existingIds.has(i.id) && !isInfiniteIngredient(i.name))
    }, [ingredients, rows])

    const groupedPreview = useMemo(() => {
        const map = new Map<string, { supplier: SupplierItem; items: DraftRow[] }>()
        for (const row of rows) {
            if (!row.included || !row.supplierId || row.requestedQty <= 0) continue
            const sup = suppliers.find((s) => s.id === row.supplierId)
            if (!sup) continue
            const entry = map.get(sup.id) ?? { supplier: sup, items: [] }
            entry.items.push(row)
            map.set(sup.id, entry)
        }
        return Array.from(map.values())
    }, [rows, suppliers])

    const handleAddExisting = () => {
        if (!addIngredientId) return
        const ing = ingredients.find((i) => i.id === addIngredientId)
        if (!ing) return
        const status = getIngredientStockStatus(ing)
        setRows((prev) => [
            ...prev,
            {
                key: ing.id,
                included: true,
                ingredientId: ing.id,
                name: ing.name,
                currentQty: ing.quantity,
                status: status === 'OUT' ? 'OUT' : status === 'LOW' ? 'LOW' : 'OK',
                supplierId: defaultSupplierIdForIngredient(ing, suppliers, initialSupplierSlug),
                requestedQty: ing.defaultRestockQty ?? (ing.type === RecipeType.BASE ? 1000 : 100),
            },
        ])
        setAddIngredientId('')
    }

    const handleAddCustom = () => {
        const trimmed = customName.trim()
        const qty = parseFloat(customQty)
        if (!trimmed || Number.isNaN(qty) || qty <= 0) return
        setRows((prev) => [
            ...prev,
            {
                key: `custom-${Date.now()}`,
                included: true,
                ingredientId: null,
                name: trimmed,
                currentQty: null,
                status: 'CUSTOM',
                supplierId: customSupplierId || suppliers[0]?.id || '',
                requestedQty: qty,
            },
        ])
        setCustomName('')
    }

    const handleSubmit = () => {
        setError(null)
        const drafts: DraftOrderInput[] = groupedPreview.map((group) => ({
            supplierId: group.supplier.id,
            items: group.items.map((item) => ({
                ingredientId: item.ingredientId,
                requestedName: item.name,
                requestedQty: item.requestedQty,
            })),
        }))

        if (drafts.length === 0) {
            setError('Please include at least one item with a valid quantity.')
            return
        }

        startTransition(async () => {
            const res = await createRestockDrafts(drafts)
            if (res.error) {
                setError(res.error)
                return
            }
            if (res.orderIds && res.orderIds.length === 1) {
                router.push(`/admin/restock/${res.orderIds[0]}`)
            } else {
                router.push('/admin/restock')
            }
        })
    }

    return (
        <div className="space-y-6">
            {/* Main Items List */}
            <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-border bg-brand-cream/50 flex items-center justify-between">
                    <h2 className="font-semibold text-lg text-brand-warm-brown">Items to Restock</h2>
                    <Badge variant="secondary">{rows.filter((r) => r.included).length} selected</Badge>
                </div>

                {rows.length === 0 ? (
                    <div className="p-8 text-center text-sm text-brand-stone">
                        All tracked ingredients are currently above their low-stock thresholds. You can still add any ingredient below to start a draft.
                    </div>
                ) : (
                    <div className="divide-y divide-border text-sm">
                        <div className="grid grid-cols-12 gap-3 px-6 py-2 bg-brand-cream/30 text-xs font-medium text-brand-stone uppercase tracking-wider">
                            <div className="col-span-1">Use</div>
                            <div className="col-span-4">Ingredient</div>
                            <div className="col-span-3">Supplier</div>
                            <div className="col-span-3 text-right">Target Qty (g)</div>
                            <div className="col-span-1"></div>
                        </div>

                        {rows.map((row) => (
                            <div
                                key={row.key}
                                className={`grid grid-cols-12 gap-3 px-6 py-3 items-center ${
                                    row.included ? '' : 'opacity-50'
                                }`}
                            >
                                <div className="col-span-1">
                                    <input
                                        type="checkbox"
                                        checked={row.included}
                                        onChange={(e) =>
                                            setRows((prev) =>
                                                prev.map((r) =>
                                                    r.key === row.key ? { ...r, included: e.target.checked } : r
                                                )
                                            )
                                        }
                                        className="h-4 w-4 rounded border-gray-300"
                                    />
                                </div>

                                <div className="col-span-4 min-w-0">
                                    <div className="font-medium truncate flex items-center gap-2">
                                        <span className="truncate">{row.name}</span>
                                        {row.status === 'OUT' && (
                                            <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                                                Out
                                            </Badge>
                                        )}
                                        {row.status === 'LOW' && (
                                            <Badge
                                                variant="outline"
                                                className="text-[10px] px-1.5 py-0 bg-amber-50 text-amber-800 border-amber-300"
                                            >
                                                <AlertTriangle className="w-2.5 h-2.5 mr-0.5" /> Low
                                            </Badge>
                                        )}
                                        {row.status === 'CUSTOM' && (
                                            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                                                New
                                            </Badge>
                                        )}
                                    </div>
                                    {row.currentQty !== null && (
                                        <p className="text-xs text-muted-foreground">
                                            Current stock: {row.currentQty} g
                                        </p>
                                    )}
                                </div>

                                <div className="col-span-3">
                                    <select
                                        value={row.supplierId}
                                        onChange={(e) =>
                                            setRows((prev) =>
                                                prev.map((r) =>
                                                    r.key === row.key ? { ...r, supplierId: e.target.value } : r
                                                )
                                            )
                                        }
                                        className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                                    >
                                        {suppliers.map((s) => (
                                            <option key={s.id} value={s.id}>
                                                {s.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="col-span-3 flex items-center justify-end gap-1.5">
                                    <Input
                                        type="number"
                                        min="1"
                                        step="1"
                                        value={row.requestedQty}
                                        onChange={(e) => {
                                            const val = parseFloat(e.target.value)
                                            setRows((prev) =>
                                                prev.map((r) =>
                                                    r.key === row.key
                                                        ? { ...r, requestedQty: Number.isNaN(val) ? 0 : val }
                                                        : r
                                                )
                                            )
                                        }}
                                        className="h-8 w-24 text-right font-mono"
                                    />
                                    <span className="text-xs text-muted-foreground">g</span>
                                </div>

                                <div className="col-span-1 flex justify-end">
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7 text-muted-foreground hover:text-red-600"
                                        onClick={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* Add Extra Items Footer */}
                <div className="p-4 border-t border-border bg-muted/20 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex items-center gap-2">
                        <select
                            value={addIngredientId}
                            onChange={(e) => setAddIngredientId(e.target.value)}
                            className="flex h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm"
                        >
                            <option value="">+ Add another inventory ingredient...</option>
                            {availableToAdd.map((i) => (
                                <option key={i.id} value={i.id}>
                                    {i.name} ({i.quantity}g in stock)
                                </option>
                            ))}
                        </select>
                        <Button type="button" variant="outline" size="sm" onClick={handleAddExisting} disabled={!addIngredientId}>
                            <Plus className="h-4 w-4 mr-1" /> Add
                        </Button>
                    </div>

                    <div className="flex items-center gap-2">
                        <Input
                            value={customName}
                            onChange={(e) => setCustomName(e.target.value)}
                            placeholder="Or add a new item to buy..."
                            className="h-9 flex-1 text-sm"
                        />
                        <Input
                            type="number"
                            value={customQty}
                            onChange={(e) => setCustomQty(e.target.value)}
                            className="h-9 w-20 text-right text-sm"
                            placeholder="g"
                        />
                        <select
                            value={customSupplierId}
                            onChange={(e) => setCustomSupplierId(e.target.value)}
                            className="h-9 rounded-md border border-input bg-background px-2 text-xs"
                        >
                            {suppliers.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.name}
                                </option>
                            ))}
                        </select>
                        <Button type="button" variant="outline" size="sm" onClick={handleAddCustom} disabled={!customName.trim()}>
                            <Plus className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
            </div>

            {/* Summary & Create Action */}
            <div className="rounded-xl border border-border bg-card p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                    <h3 className="font-semibold text-brand-warm-brown">Drafts to Create</h3>
                    {groupedPreview.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No items selected yet.</p>
                    ) : (
                        <div className="flex flex-wrap gap-2 pt-1">
                            {groupedPreview.map((g) => (
                                <Badge key={g.supplier.id} variant="secondary" className="text-xs">
                                    {g.supplier.name}: {g.items.length} item{g.items.length === 1 ? '' : 's'}
                                </Badge>
                            ))}
                        </div>
                    )}
                    {error && <p className="text-sm text-red-600 pt-1">{error}</p>}
                </div>

                <Button
                    type="button"
                    onClick={handleSubmit}
                    disabled={isPending || groupedPreview.length === 0}
                    className="bg-brand-warm-brown hover:bg-brand-warm-brown/90 text-brand-cream"
                >
                    <ShoppingCart className="mr-2 h-4 w-4" />
                    {isPending
                        ? 'Creating Drafts...'
                        : `Create ${groupedPreview.length || ''} Restock Draft${groupedPreview.length === 1 ? '' : 's'}`}
                </Button>
            </div>
        </div>
    )
}
