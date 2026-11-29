'use client'

import { useState, useActionState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog'
import { Beaker, Leaf, Pencil, Check, X, Settings2, ExternalLink, AlertTriangle } from 'lucide-react'
import { RecipeType } from '@/lib/generated/prisma'
import {
    updateIngredientQuantity,
    updateIngredientRestockSettings,
    UpdateSettingsState,
} from '@/app/actions/ingredient'
import { getIngredientStockStatus, isInfiniteIngredient } from '@/lib/suppliers'

export interface SupplierOption {
    id: string
    name: string
    slug: string
    websiteUrl: string
}

export interface IngredientDisplay {
    id: string
    name: string
    quantity: number
    unit: string
    type: RecipeType
    notes: string | null
    reorderThreshold: number | null
    defaultRestockQty: number | null
    preferredSupplierId: string | null
    preferredSupplier: SupplierOption | null
    supplierProductUrl: string | null
}

export function IngredientRow({
    ingredient,
    suppliers,
}: {
    ingredient: IngredientDisplay
    suppliers: SupplierOption[]
}) {
    const isInfinite = isInfiniteIngredient(ingredient.name)
    const stockStatus = getIngredientStockStatus(ingredient)
    const [isEditing, setIsEditing] = useState(false)
    const [settingsOpen, setSettingsOpen] = useState(false)

    return (
        <div className="grid grid-cols-12 gap-3 px-6 py-3 items-center hover:bg-muted/50 transition-colors">
            <div className="col-span-3 min-w-0">
                <div className="font-medium truncate flex items-center gap-2">
                    <span className="truncate">{ingredient.name}</span>
                    {stockStatus === 'OUT' && (
                        <Badge variant="destructive" className="text-[10px] px-1.5 py-0 shrink-0">
                            Out
                        </Badge>
                    )}
                    {stockStatus === 'LOW' && (
                        <Badge
                            variant="outline"
                            className="text-[10px] px-1.5 py-0 shrink-0 bg-amber-50 text-amber-800 border-amber-300"
                        >
                            <AlertTriangle className="w-2.5 h-2.5 mr-0.5" />
                            Low
                        </Badge>
                    )}
                </div>
                {ingredient.notes && (
                    <p className="text-xs text-muted-foreground truncate mt-0.5">{ingredient.notes}</p>
                )}
            </div>

            <div className="col-span-2">
                {ingredient.type === RecipeType.BASE ? (
                    <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                        <Beaker className="w-3 h-3 mr-1" /> Base
                    </Badge>
                ) : (
                    <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                        <Leaf className="w-3 h-3 mr-1" /> Style
                    </Badge>
                )}
            </div>

            <div className="col-span-3 min-w-0">
                {ingredient.preferredSupplier ? (
                    <div className="flex items-center gap-1.5 min-w-0">
                        <Badge variant="secondary" className="truncate max-w-full font-normal">
                            {ingredient.preferredSupplier.name}
                        </Badge>
                        {ingredient.supplierProductUrl && (
                            <a
                                href={ingredient.supplierProductUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-muted-foreground hover:text-foreground shrink-0"
                                title="Open product page"
                            >
                                <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                        )}
                    </div>
                ) : (
                    <span className="text-xs text-muted-foreground/60 italic">Unassigned</span>
                )}
                {ingredient.reorderThreshold !== null && !isInfinite && (
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                        Reorder ≤ {ingredient.reorderThreshold}g
                        {ingredient.defaultRestockQty ? ` · Buy ${ingredient.defaultRestockQty}g` : ''}
                    </div>
                )}
            </div>

            <div className="col-span-3 text-right font-mono flex items-center justify-end gap-2">
                {isEditing ? (
                    <EditQuantityForm
                        id={ingredient.id}
                        initialQuantity={ingredient.quantity}
                        onCancel={() => setIsEditing(false)}
                        onSuccess={() => setIsEditing(false)}
                    />
                ) : (
                    <>
                        <span
                            className={
                                stockStatus === 'OUT'
                                    ? 'text-red-600 font-semibold'
                                    : stockStatus === 'LOW'
                                      ? 'text-amber-700 font-semibold'
                                      : ''
                            }
                        >
                            {isInfinite ? <span className="text-xl">∞</span> : Math.round(ingredient.quantity * 100) / 100}
                        </span>
                        <span className="text-muted-foreground text-xs">{ingredient.unit}</span>
                        {!isInfinite && (
                            <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-muted-foreground hover:text-foreground"
                                onClick={() => setIsEditing(true)}
                                title="Edit stock quantity"
                            >
                                <Pencil className="h-3 w-3" />
                                <span className="sr-only">Edit quantity</span>
                            </Button>
                        )}
                    </>
                )}
            </div>

            <div className="col-span-1 flex justify-end">
                <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
                    <DialogTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-foreground"
                            title="Supplier & restock settings"
                        >
                            <Settings2 className="h-4 w-4" />
                            <span className="sr-only">Restock settings</span>
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md">
                        <DialogHeader>
                            <DialogTitle>Restock Settings — {ingredient.name}</DialogTitle>
                            <DialogDescription>
                                Assign a primary supplier, low-stock threshold, and default restock quantity (in grams).
                            </DialogDescription>
                        </DialogHeader>
                        <RestockSettingsForm
                            ingredient={ingredient}
                            suppliers={suppliers}
                            onSuccess={() => setSettingsOpen(false)}
                            onCancel={() => setSettingsOpen(false)}
                        />
                    </DialogContent>
                </Dialog>
            </div>
        </div>
    )
}

function EditQuantityForm({
    id,
    initialQuantity,
    onCancel,
    onSuccess,
}: {
    id: string
    initialQuantity: number
    onCancel: () => void
    onSuccess: () => void
}) {
    const [, action, isPending] = useActionState(async (prev: any, formData: FormData) => {
        const result = await updateIngredientQuantity(prev, formData)
        if (result.success) {
            onSuccess()
        }
        return result
    }, {})

    return (
        <form action={action} className="flex items-center gap-1 justify-end">
            <input type="hidden" name="id" value={id} />
            <Input
                name="quantity"
                type="number"
                step="0.01"
                defaultValue={initialQuantity}
                className="h-7 w-20 px-2 py-1 text-right"
                autoFocus
            />
            <Button
                type="submit"
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-green-600 hover:text-green-700 hover:bg-green-50"
                disabled={isPending}
            >
                <Check className="h-4 w-4" />
            </Button>
            <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-red-600 hover:text-red-700 hover:bg-red-50"
                onClick={onCancel}
            >
                <X className="h-4 w-4" />
            </Button>
        </form>
    )
}

function RestockSettingsForm({
    ingredient,
    suppliers,
    onSuccess,
    onCancel,
}: {
    ingredient: IngredientDisplay
    suppliers: SupplierOption[]
    onSuccess: () => void
    onCancel: () => void
}) {
    const [state, action, isPending] = useActionState<UpdateSettingsState, FormData>(
        async (prev, formData) => {
            const result = await updateIngredientRestockSettings(prev, formData)
            if (result.success) {
                onSuccess()
            }
            return result
        },
        {}
    )

    return (
        <form action={action} className="space-y-4">
            <input type="hidden" name="id" value={ingredient.id} />

            <div>
                <label className="block text-sm font-medium mb-1">Preferred Supplier</label>
                <select
                    name="preferredSupplierId"
                    defaultValue={ingredient.preferredSupplierId || ''}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                    <option value="">Unassigned / Boutique</option>
                    {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                            {s.name}
                        </option>
                    ))}
                </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
                <div>
                    <label className="block text-sm font-medium mb-1">Low-Stock Threshold (g)</label>
                    <Input
                        name="reorderThreshold"
                        type="number"
                        step="1"
                        min="0"
                        defaultValue={ingredient.reorderThreshold ?? ''}
                        placeholder={ingredient.type === RecipeType.BASE ? 'e.g. 500' : 'e.g. 30'}
                    />
                </div>
                <div>
                    <label className="block text-sm font-medium mb-1">Default Restock Qty (g)</label>
                    <Input
                        name="defaultRestockQty"
                        type="number"
                        step="1"
                        min="0"
                        defaultValue={ingredient.defaultRestockQty ?? ''}
                        placeholder={ingredient.type === RecipeType.BASE ? 'e.g. 1000' : 'e.g. 100'}
                    />
                </div>
            </div>

            <div>
                <label className="block text-sm font-medium mb-1">Direct Product URL (optional)</label>
                <Input
                    name="supplierProductUrl"
                    type="url"
                    defaultValue={ingredient.supplierProductUrl ?? ''}
                    placeholder="https://www.edenbotanicals.com/..."
                />
                <p className="text-xs text-muted-foreground mt-1">
                    Used for 1-click links when shopping on the supplier&apos;s site.
                </p>
            </div>

            <div>
                <label className="block text-sm font-medium mb-1">Notes</label>
                <Input
                    name="notes"
                    defaultValue={ingredient.notes ?? ''}
                    placeholder="Optional notes..."
                />
            </div>

            {state.error && <p className="text-sm text-red-600">{state.error}</p>}

            <DialogFooter>
                <Button type="button" variant="outline" onClick={onCancel}>
                    Cancel
                </Button>
                <Button type="submit" disabled={isPending}>
                    {isPending ? 'Saving...' : 'Save Settings'}
                </Button>
            </DialogFooter>
        </form>
    )
}
