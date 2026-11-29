'use client'

import { useMemo, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Search } from 'lucide-react'
import { IngredientDisplay, IngredientRow, SupplierOption } from './IngredientRow'
import { getIngredientStockStatus } from '@/lib/suppliers'

export function IngredientsTable({
    ingredients,
    suppliers,
}: {
    ingredients: IngredientDisplay[]
    suppliers: SupplierOption[]
}) {
    const [search, setSearch] = useState('')
    const [statusFilter, setStatusFilter] = useState<'ALL' | 'LOW_OR_OUT'>('ALL')
    const [supplierFilter, setSupplierFilter] = useState<string>('ALL')

    const lowOrOutCount = useMemo(
        () =>
            ingredients.filter((i) => {
                const s = getIngredientStockStatus(i)
                return s === 'OUT' || s === 'LOW'
            }).length,
        [ingredients]
    )

    const filtered = useMemo(() => {
        return ingredients.filter((ing) => {
            if (search.trim()) {
                const q = search.toLowerCase()
                const matchesName = ing.name.toLowerCase().includes(q)
                const matchesNotes = ing.notes?.toLowerCase().includes(q)
                if (!matchesName && !matchesNotes) return false
            }

            if (statusFilter === 'LOW_OR_OUT') {
                const s = getIngredientStockStatus(ing)
                if (s !== 'OUT' && s !== 'LOW') return false
            }

            if (supplierFilter === 'UNASSIGNED') {
                if (ing.preferredSupplierId !== null) return false
            } else if (supplierFilter !== 'ALL') {
                if (ing.preferredSupplierId !== supplierFilter) return false
            }

            return true
        })
    }, [ingredients, search, statusFilter, supplierFilter])

    return (
        <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border flex flex-wrap items-center gap-3 bg-brand-cream/50">
                <div className="flex items-center gap-2 mr-auto">
                    <h2 className="font-semibold text-lg text-brand-warm-brown">Current Stock</h2>
                    <Badge
                        variant="secondary"
                        className="bg-brand-terracotta-light text-brand-terracotta border-brand-terracotta/15"
                    >
                        {filtered.length} / {ingredients.length}
                    </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                        <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Filter ingredients..."
                            className="h-8 pl-8 w-44 text-xs bg-background"
                        />
                    </div>

                    <div className="flex rounded-md border border-input bg-background p-0.5">
                        <Button
                            type="button"
                            size="sm"
                            variant={statusFilter === 'ALL' ? 'secondary' : 'ghost'}
                            className="h-7 px-2.5 text-xs"
                            onClick={() => setStatusFilter('ALL')}
                        >
                            All
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant={statusFilter === 'LOW_OR_OUT' ? 'secondary' : 'ghost'}
                            className="h-7 px-2.5 text-xs"
                            onClick={() => setStatusFilter('LOW_OR_OUT')}
                        >
                            Low / Out ({lowOrOutCount})
                        </Button>
                    </div>

                    <select
                        value={supplierFilter}
                        onChange={(e) => setSupplierFilter(e.target.value)}
                        className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                        aria-label="Filter by supplier"
                    >
                        <option value="ALL">All Suppliers</option>
                        {suppliers.map((s) => (
                            <option key={s.id} value={s.id}>
                                {s.name}
                            </option>
                        ))}
                        <option value="UNASSIGNED">Unassigned</option>
                    </select>
                </div>
            </div>

            {filtered.length === 0 ? (
                <div className="p-8 text-center text-brand-stone text-sm">
                    No ingredients match your current filters.
                </div>
            ) : (
                <div className="divide-y divide-border text-sm">
                    <div className="grid grid-cols-12 gap-3 px-6 py-2 bg-brand-cream/30 text-xs font-medium text-brand-stone uppercase tracking-wider">
                        <div className="col-span-3">Name</div>
                        <div className="col-span-2">Type</div>
                        <div className="col-span-3">Supplier &amp; Threshold</div>
                        <div className="col-span-3 text-right">Quantity</div>
                        <div className="col-span-1 text-right">Config</div>
                    </div>
                    {filtered.map((ing) => (
                        <IngredientRow key={ing.id} ingredient={ing} suppliers={suppliers} />
                    ))}
                </div>
            )}
        </div>
    )
}
