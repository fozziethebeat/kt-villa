'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { RecipeType } from '@/lib/generated/prisma'
import { ParsedInvoiceLine, ParsedInvoiceResult, SuggestedLineAction } from '@/lib/invoice-parser'
import { reconcileInvoice } from '@/app/actions/restock'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
    FileUp,
    Loader2,
    CheckCircle2,
    AlertTriangle,
    Plus,
    Sparkles,
    FileText,
    RotateCcw,
} from 'lucide-react'

interface SupplierOption {
    id: string
    name: string
    slug: string
}

interface IngredientOption {
    id: string
    name: string
    quantity: number
    unit: string
    type: RecipeType
}

interface ExpectedDraftItem {
    id: string
    ingredientId: string | null
    requestedName: string
    requestedQty: number
}

interface EditableLine {
    key: string
    rawDescription: string
    sku: string | null
    packSizeText: string | null
    packCount: number
    conversionNote: string
    confidence: 'HIGH' | 'MEDIUM' | 'LOW'
    action: SuggestedLineAction
    matchedIngredientId: string
    newIngredientName: string
    newIngredientType: RecipeType
    quantityGrams: number
}

export function InvoiceReconcileClient({
    suppliers,
    ingredients,
    order,
}: {
    suppliers: SupplierOption[]
    ingredients: IngredientOption[]
    order?: {
        id: string
        supplierId: string
        externalOrderNumber: string | null
        items: ExpectedDraftItem[]
    }
}) {
    const router = useRouter()
    const [isParsing, setIsParsing] = useState(false)
    const [isConfirming, startTransition] = useTransition()
    const [error, setError] = useState<string | null>(null)

    const [selectedFile, setSelectedFile] = useState<File | null>(null)
    const [invoiceUrl, setInvoiceUrl] = useState<string | null>(null)
    const [supplierId, setSupplierId] = useState<string>(order?.supplierId || suppliers[0]?.id || '')
    const [externalOrderNumber, setExternalOrderNumber] = useState<string>(order?.externalOrderNumber || '')
    const [lines, setLines] = useState<EditableLine[] | null>(null)

    const ingredientMap = useMemo(() => {
        const m = new Map<string, IngredientOption>()
        for (const ing of ingredients) m.set(ing.id, ing)
        return m
    }, [ingredients])

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0] || null
        setSelectedFile(file)
        setError(null)
    }

    const handleParsePdf = async () => {
        if (!selectedFile) return
        setIsParsing(true)
        setError(null)

        try {
            const formData = new FormData()
            formData.append('file', selectedFile)
            if (order?.id) formData.append('orderId', order.id)
            if (supplierId) formData.append('supplierId', supplierId)

            const res = await fetch('/api/admin/invoices/parse', {
                method: 'POST',
                body: formData,
            })

            const data = await res.json()
            if (!res.ok) {
                throw new Error(data.error || 'Failed to parse invoice PDF')
            }

            const parsed: ParsedInvoiceResult = data.parsed
            setInvoiceUrl(data.invoiceUrl || null)

            if (!order && parsed.supplierSlug) {
                const detected = suppliers.find((s) => s.slug === parsed.supplierSlug)
                if (detected) setSupplierId(detected.id)
            }
            if (parsed.orderNumber && !externalOrderNumber) {
                setExternalOrderNumber(parsed.orderNumber)
            }

            const editable: EditableLine[] = (parsed.lines || []).map((line: ParsedInvoiceLine, idx: number) => ({
                key: `line-${idx}-${Date.now()}`,
                rawDescription: line.rawDescription,
                sku: line.sku,
                packSizeText: line.packSizeText,
                packCount: line.packCount,
                conversionNote: line.conversionNote,
                confidence: line.confidence,
                action: line.suggestedAction,
                matchedIngredientId: line.matchedIngredientId || '',
                newIngredientName: line.suggestedNewIngredientName || line.rawDescription,
                newIngredientType: line.suggestedRecipeType || RecipeType.STYLE,
                quantityGrams: line.estimatedGrams,
            }))

            setLines(editable)
        } catch (err: any) {
            setError(err?.message || 'Error analyzing invoice PDF.')
        } finally {
            setIsParsing(false)
        }
    }

    const handleAddManualLine = () => {
        setLines((prev) => [
            ...(prev || []),
            {
                key: `manual-${Date.now()}`,
                rawDescription: 'Manual line item',
                sku: null,
                packSizeText: null,
                packCount: 1,
                conversionNote: 'Manually added',
                confidence: 'HIGH',
                action: 'MATCH_EXISTING',
                matchedIngredientId: ingredients[0]?.id || '',
                newIngredientName: '',
                newIngredientType: RecipeType.STYLE,
                quantityGrams: 100,
            },
        ])
    }

    const draftDiff = useMemo(() => {
        if (!order || !lines) return null
        const matchedIds = new Set(
            lines
                .filter((l) => l.action === 'MATCH_EXISTING' && l.matchedIngredientId)
                .map((l) => l.matchedIngredientId)
        )
        const expectedIds = new Set(order.items.map((i) => i.ingredientId).filter(Boolean))

        const missingFromInvoice = order.items.filter(
            (i) => i.ingredientId && !matchedIds.has(i.ingredientId)
        )
        const oneOffCount = lines.filter(
            (l) =>
                (l.action === 'CREATE_NEW') ||
                (l.action === 'MATCH_EXISTING' && l.matchedIngredientId && !expectedIds.has(l.matchedIngredientId))
        ).length

        return { missingFromInvoice, oneOffCount }
    }, [order, lines])

    const activeCount = useMemo(
        () => (lines ? lines.filter((l) => l.action !== 'IGNORE').length : 0),
        [lines]
    )

    const handleConfirm = () => {
        if (!lines) return
        setError(null)
        startTransition(async () => {
            const res = await reconcileInvoice({
                orderId: order?.id || null,
                supplierId,
                externalOrderNumber,
                invoiceUrl,
                lines: lines.map((l) => ({
                    rawDescription: l.rawDescription,
                    sku: l.sku,
                    action: l.action,
                    matchedIngredientId: l.action === 'MATCH_EXISTING' ? l.matchedIngredientId : null,
                    newIngredientName: l.action === 'CREATE_NEW' ? l.newIngredientName : null,
                    newIngredientType: l.newIngredientType,
                    quantityGrams: l.quantityGrams,
                })),
            })

            if (res.error) {
                setError(res.error)
                return
            }

            if (res.orderId) {
                router.push(`/admin/restock/${res.orderId}`)
            } else {
                router.push('/admin/ingredients')
            }
        })
    }

    return (
        <div className="space-y-6">
            {/* Step 1: Upload PDF */}
            {!lines && (
                <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-5 max-w-2xl">
                    <div className="flex items-start gap-3">
                        <div className="p-2.5 rounded-lg bg-brand-cream text-brand-warm-brown">
                            <FileUp className="h-5 w-5" />
                        </div>
                        <div>
                            <h2 className="font-semibold text-lg text-brand-warm-brown">
                                Upload Supplier Invoice PDF
                            </h2>
                            <p className="text-sm text-muted-foreground mt-0.5">
                                Gemini will extract each itemized product, convert oz/lb/mL to grams, match your existing inventory, and flag any new one-off items for review.
                            </p>
                        </div>
                    </div>

                    {!order && (
                        <div>
                            <label className="block text-sm font-medium mb-1">
                                Supplier (auto-detected from PDF if matched)
                            </label>
                            <select
                                value={supplierId}
                                onChange={(e) => setSupplierId(e.target.value)}
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                            >
                                {suppliers.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    <label className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-border hover:border-brand-warm-brown/50 bg-muted/20 p-8 cursor-pointer transition-colors">
                        <FileText className="h-8 w-8 text-muted-foreground mb-2" />
                        <span className="text-sm font-medium text-brand-warm-brown">
                            {selectedFile ? selectedFile.name : 'Choose a PDF invoice file'}
                        </span>
                        <span className="text-xs text-muted-foreground mt-1">
                            {selectedFile
                                ? `${(selectedFile.size / 1024).toFixed(1)} KB`
                                : 'PDF up to 15 MB (Bramble Berry, Crafter\'s Choice, Eden Botanicals)'}
                        </span>
                        <input
                            type="file"
                            accept="application/pdf,.pdf"
                            onChange={handleFileChange}
                            className="hidden"
                        />
                    </label>

                    {error && <p className="text-sm text-red-600">{error}</p>}

                    <div className="flex justify-end">
                        <Button
                            type="button"
                            onClick={handleParsePdf}
                            disabled={!selectedFile || isParsing}
                            className="bg-brand-warm-brown hover:bg-brand-warm-brown/90 text-brand-cream"
                        >
                            {isParsing ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    Analyzing PDF &amp; Converting to Grams...
                                </>
                            ) : (
                                <>
                                    <Sparkles className="mr-2 h-4 w-4" />
                                    Extract Items from PDF
                                </>
                            )}
                        </Button>
                    </div>
                </div>
            )}

            {/* Step 2: Review & Confirm */}
            {lines && (
                <div className="space-y-6">
                    {/* Metadata bar */}
                    <div className="rounded-xl border border-border bg-card p-5 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                        <div>
                            <label className="block text-xs font-medium text-muted-foreground mb-1">Supplier</label>
                            <select
                                value={supplierId}
                                onChange={(e) => setSupplierId(e.target.value)}
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                            >
                                {suppliers.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-muted-foreground mb-1">
                                Invoice / Order # (optional)
                            </label>
                            <Input
                                value={externalOrderNumber}
                                onChange={(e) => setExternalOrderNumber(e.target.value)}
                                placeholder="Detected or enter manually"
                                className="h-9"
                            />
                        </div>
                        <div className="flex justify-end">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    setLines(null)
                                    setError(null)
                                }}
                            >
                                <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Upload Different PDF
                            </Button>
                        </div>
                    </div>

                    {/* Draft Diff Banner */}
                    {draftDiff && (draftDiff.missingFromInvoice.length > 0 || draftDiff.oneOffCount > 0) && (
                        <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 text-sm space-y-1.5">
                            {draftDiff.oneOffCount > 0 && (
                                <p className="text-amber-950">
                                    <strong>+{draftDiff.oneOffCount} one-off item{draftDiff.oneOffCount === 1 ? '' : 's'}</strong> found on the invoice that weren&apos;t on your original draft — they&apos;ll be added to your inventory too.
                                </p>
                            )}
                            {draftDiff.missingFromInvoice.length > 0 && (
                                <p className="text-amber-900 flex items-center gap-1.5">
                                    <AlertTriangle className="h-4 w-4 shrink-0" />
                                    <span>
                                        <strong>Not on invoice (backordered or removed):</strong>{' '}
                                        {draftDiff.missingFromInvoice.map((i) => i.requestedName).join(', ')}
                                    </span>
                                </p>
                            )}
                        </div>
                    )}

                    {/* Reconciliation Table */}
                    <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                        <div className="px-6 py-4 border-b border-border bg-brand-cream/50 flex items-center justify-between">
                            <div>
                                <h2 className="font-semibold text-lg text-brand-warm-brown">
                                    Review Extracted Items
                                </h2>
                                <p className="text-xs text-muted-foreground">
                                    Verify matches and gram conversions before updating your inventory. Future invoices from this supplier will remember these mappings.
                                </p>
                            </div>
                            <Button type="button" variant="outline" size="sm" onClick={handleAddManualLine}>
                                <Plus className="mr-1 h-3.5 w-3.5" /> Add Row
                            </Button>
                        </div>

                        <div className="divide-y divide-border text-sm">
                            {lines.map((line) => {
                                const matchedIng = line.matchedIngredientId
                                    ? ingredientMap.get(line.matchedIngredientId)
                                    : null
                                const isIgnored = line.action === 'IGNORE'

                                return (
                                    <div
                                        key={line.key}
                                        className={`p-4 md:px-6 grid grid-cols-1 md:grid-cols-12 gap-3 items-start ${
                                            isIgnored ? 'opacity-50 bg-muted/20' : ''
                                        }`}
                                    >
                                        {/* Invoice Description */}
                                        <div className="md:col-span-4 space-y-1 min-w-0">
                                            <div className="font-medium text-brand-warm-brown break-words">
                                                {line.rawDescription}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                                {line.sku && <span className="font-mono">SKU: {line.sku}</span>}
                                                {line.packSizeText && (
                                                    <Badge variant="secondary" className="text-[10px] font-normal">
                                                        {line.packCount} × {line.packSizeText}
                                                    </Badge>
                                                )}
                                                {line.confidence === 'LOW' && (
                                                    <Badge
                                                        variant="outline"
                                                        className="text-[10px] bg-amber-50 text-amber-800 border-amber-300"
                                                    >
                                                        Check carefully
                                                    </Badge>
                                                )}
                                            </div>
                                            {line.conversionNote && (
                                                <p className="text-[11px] text-muted-foreground">{line.conversionNote}</p>
                                            )}
                                        </div>

                                        {/* Action Selector */}
                                        <div className="md:col-span-2">
                                            <select
                                                value={line.action}
                                                onChange={(e) => {
                                                    const nextAction = e.target.value as SuggestedLineAction
                                                    setLines((prev) =>
                                                        prev!.map((l) =>
                                                            l.key === line.key ? { ...l, action: nextAction } : l
                                                        )
                                                    )
                                                }}
                                                className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs font-medium"
                                            >
                                                <option value="MATCH_EXISTING">Match Existing</option>
                                                <option value="CREATE_NEW">Create New</option>
                                                <option value="IGNORE">Ignore</option>
                                            </select>
                                        </div>

                                        {/* Target Ingredient */}
                                        <div className="md:col-span-4 space-y-1.5">
                                            {line.action === 'MATCH_EXISTING' && (
                                                <>
                                                    <select
                                                        value={line.matchedIngredientId}
                                                        onChange={(e) =>
                                                            setLines((prev) =>
                                                                prev!.map((l) =>
                                                                    l.key === line.key
                                                                        ? { ...l, matchedIngredientId: e.target.value }
                                                                        : l
                                                                )
                                                            )
                                                        }
                                                        className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                                                    >
                                                        <option value="">Select existing ingredient...</option>
                                                        {ingredients.map((ing) => (
                                                            <option key={ing.id} value={ing.id}>
                                                                {ing.name} ({Math.round(ing.quantity * 10) / 10}g)
                                                            </option>
                                                        ))}
                                                    </select>
                                                    {matchedIng && (
                                                        <p className="text-[11px] text-green-700 font-mono">
                                                            {Math.round(matchedIng.quantity * 10) / 10}g →{' '}
                                                            {Math.round((matchedIng.quantity + (line.quantityGrams || 0)) * 10) / 10}g
                                                        </p>
                                                    )}
                                                </>
                                            )}

                                            {line.action === 'CREATE_NEW' && (
                                                <div className="flex items-center gap-1.5">
                                                    <Input
                                                        value={line.newIngredientName}
                                                        onChange={(e) =>
                                                            setLines((prev) =>
                                                                prev!.map((l) =>
                                                                    l.key === line.key
                                                                        ? { ...l, newIngredientName: e.target.value }
                                                                        : l
                                                                )
                                                            )
                                                        }
                                                        placeholder="New ingredient name"
                                                        className="h-8 text-xs flex-1"
                                                    />
                                                    <select
                                                        value={line.newIngredientType}
                                                        onChange={(e) =>
                                                            setLines((prev) =>
                                                                prev!.map((l) =>
                                                                    l.key === line.key
                                                                        ? { ...l, newIngredientType: e.target.value as RecipeType }
                                                                        : l
                                                                )
                                                            )
                                                        }
                                                        className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                                                    >
                                                        <option value={RecipeType.BASE}>Base</option>
                                                        <option value={RecipeType.STYLE}>Style</option>
                                                    </select>
                                                </div>
                                            )}

                                            {line.action === 'IGNORE' && (
                                                <span className="text-xs text-muted-foreground italic">
                                                    Skipped (shipping, tax, or non-ingredient)
                                                </span>
                                            )}
                                        </div>

                                        {/* Grams Input */}
                                        <div className="md:col-span-2 flex items-center justify-end gap-1.5">
                                            {!isIgnored ? (
                                                <>
                                                    <span className="text-xs text-muted-foreground">+</span>
                                                    <Input
                                                        type="number"
                                                        step="0.1"
                                                        min="0"
                                                        value={line.quantityGrams}
                                                        onChange={(e) => {
                                                            const val = parseFloat(e.target.value)
                                                            setLines((prev) =>
                                                                prev!.map((l) =>
                                                                    l.key === line.key
                                                                        ? { ...l, quantityGrams: Number.isNaN(val) ? 0 : val }
                                                                        : l
                                                                )
                                                            )
                                                        }}
                                                        className="h-8 w-24 text-right font-mono text-xs"
                                                    />
                                                    <span className="text-xs text-muted-foreground">g</span>
                                                </>
                                            ) : (
                                                <span className="text-xs text-muted-foreground">—</span>
                                            )}
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>

                    {error && <p className="text-sm text-red-600">{error}</p>}

                    {/* Confirm Footer */}
                    <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
                        <p className="text-sm text-muted-foreground">
                            Ready to apply <strong>{activeCount}</strong> item{activeCount === 1 ? '' : 's'} to your inventory (all converted to grams).
                        </p>
                        <Button
                            type="button"
                            onClick={handleConfirm}
                            disabled={isConfirming || activeCount === 0}
                            className="bg-brand-warm-brown hover:bg-brand-warm-brown/90 text-brand-cream"
                        >
                            {isConfirming ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Updating Inventory...
                                </>
                            ) : (
                                <>
                                    <CheckCircle2 className="mr-2 h-4 w-4" /> Confirm &amp; Update Inventory
                                </>
                            )}
                        </Button>
                    </div>
                </div>
            )}
        </div>
    )
}
