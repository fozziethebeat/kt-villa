'use server'

import prisma from '@/lib/prisma'
import { revalidatePath } from 'next/cache'
import { InventoryTransactionReason, RecipeType, RestockOrderStatus } from '@/lib/generated/prisma'

export interface DraftOrderInput {
    supplierId: string
    notes?: string
    items: {
        ingredientId?: string | null
        requestedName: string
        requestedQty: number
    }[]
}

export async function createRestockDrafts(drafts: DraftOrderInput[]) {
    const validDrafts = drafts
        .map((d) => ({
            ...d,
            items: d.items.filter((i) => i.requestedName.trim().length > 0 && i.requestedQty > 0),
        }))
        .filter((d) => d.supplierId && d.items.length > 0)

    if (validDrafts.length === 0) {
        return { error: 'Select at least one supplier with one or more items.' }
    }

    try {
        const created = await prisma.$transaction(async (tx) => {
            const orders = []
            for (const draft of validDrafts) {
                const order = await tx.restockOrder.create({
                    data: {
                        supplierId: draft.supplierId,
                        status: RestockOrderStatus.DRAFT,
                        notes: draft.notes?.trim() || null,
                        items: {
                            create: draft.items.map((item) => ({
                                ingredientId: item.ingredientId || null,
                                requestedName: item.requestedName.trim(),
                                requestedQty: item.requestedQty,
                            })),
                        },
                    },
                })
                orders.push(order)
            }
            return orders
        })

        revalidatePath('/admin/restock')
        revalidatePath('/admin/ingredients')
        return { success: true, orderIds: created.map((o) => o.id) }
    } catch (error) {
        console.error('Failed to create restock drafts:', error)
        return { error: 'Failed to create restock draft(s).' }
    }
}

export async function toggleRestockItemChecked(itemId: string, checked: boolean) {
    try {
        const item = await prisma.restockOrderItem.update({
            where: { id: itemId },
            data: { checkedInCart: checked },
            select: { orderId: true },
        })
        revalidatePath(`/admin/restock/${item.orderId}`)
        return { success: true }
    } catch (error) {
        console.error('Failed to toggle item checked:', error)
        return { error: 'Failed to update item state.' }
    }
}

export async function updateRestockDraftItemQty(itemId: string, requestedQty: number) {
    if (Number.isNaN(requestedQty) || requestedQty <= 0) {
        return { error: 'Quantity must be greater than 0.' }
    }
    try {
        const item = await prisma.restockOrderItem.update({
            where: { id: itemId },
            data: { requestedQty },
            select: { orderId: true },
        })
        revalidatePath(`/admin/restock/${item.orderId}`)
        return { success: true }
    } catch (error) {
        console.error('Failed to update item quantity:', error)
        return { error: 'Failed to update quantity.' }
    }
}

export async function removeRestockDraftItem(itemId: string) {
    try {
        const item = await prisma.restockOrderItem.delete({
            where: { id: itemId },
            select: { orderId: true },
        })
        revalidatePath(`/admin/restock/${item.orderId}`)
        revalidatePath('/admin/restock')
        return { success: true }
    } catch (error) {
        console.error('Failed to remove item:', error)
        return { error: 'Failed to remove item.' }
    }
}

export async function addRestockDraftItem(
    orderId: string,
    input: { ingredientId?: string | null; requestedName: string; requestedQty: number }
) {
    if (!input.requestedName.trim() || Number.isNaN(input.requestedQty) || input.requestedQty <= 0) {
        return { error: 'Item name and positive quantity are required.' }
    }
    try {
        await prisma.restockOrderItem.create({
            data: {
                orderId,
                ingredientId: input.ingredientId || null,
                requestedName: input.requestedName.trim(),
                requestedQty: input.requestedQty,
            },
        })
        revalidatePath(`/admin/restock/${orderId}`)
        revalidatePath('/admin/restock')
        return { success: true }
    } catch (error) {
        console.error('Failed to add restock item:', error)
        return { error: 'Failed to add item to draft.' }
    }
}

export async function markRestockOrderStatus(
    orderId: string,
    status: RestockOrderStatus,
    options?: { externalOrderNumber?: string | null; notes?: string | null }
) {
    try {
        const data: any = { status }
        if (status === RestockOrderStatus.ORDERED) {
            data.orderedAt = new Date()
        }
        if (options?.externalOrderNumber !== undefined) {
            data.externalOrderNumber = options.externalOrderNumber?.trim() || null
        }
        if (options?.notes !== undefined) {
            data.notes = options.notes?.trim() || null
        }

        await prisma.restockOrder.update({
            where: { id: orderId },
            data,
        })

        revalidatePath(`/admin/restock/${orderId}`)
        revalidatePath('/admin/restock')
        return { success: true }
    } catch (error) {
        console.error('Failed to update order status:', error)
        return { error: 'Failed to update order status.' }
    }
}

export async function deleteRestockOrder(orderId: string) {
    try {
        await prisma.restockOrder.delete({
            where: { id: orderId },
        })
        revalidatePath('/admin/restock')
        return { success: true }
    } catch (error) {
        console.error('Failed to delete restock order:', error)
        return { error: 'Failed to delete restock order.' }
    }
}

export interface ReconcileLineInput {
    rawDescription: string
    sku?: string | null
    action: 'MATCH_EXISTING' | 'CREATE_NEW' | 'IGNORE'
    matchedIngredientId?: string | null
    newIngredientName?: string | null
    newIngredientType?: RecipeType
    quantityGrams: number
}

export interface ReconcileInvoiceInput {
    orderId?: string | null
    supplierId: string
    externalOrderNumber?: string | null
    invoiceUrl?: string | null
    notes?: string | null
    lines: ReconcileLineInput[]
}

export async function reconcileInvoice(input: ReconcileInvoiceInput) {
    if (!input.supplierId) {
        return { error: 'Please select a supplier before confirming.' }
    }

    const activeLines = input.lines.filter((l) => l.action !== 'IGNORE')
    if (activeLines.length === 0) {
        return { error: 'At least one non-ignored invoice line is required to update inventory.' }
    }

    for (const line of activeLines) {
        if (Number.isNaN(line.quantityGrams) || line.quantityGrams <= 0) {
            return { error: `Quantity in grams must be greater than 0 for "${line.rawDescription}".` }
        }
        if (line.action === 'MATCH_EXISTING' && !line.matchedIngredientId) {
            return { error: `Please choose an existing ingredient for "${line.rawDescription}".` }
        }
        if (line.action === 'CREATE_NEW' && !line.newIngredientName?.trim()) {
            return { error: `Please enter a name for the new ingredient "${line.rawDescription}".` }
        }
    }

    try {
        const resultOrderId = await prisma.$transaction(async (tx) => {
            let orderId = input.orderId || null

            if (orderId) {
                await tx.restockOrder.update({
                    where: { id: orderId },
                    data: {
                        supplierId: input.supplierId,
                        status: RestockOrderStatus.RECEIVED,
                        receivedAt: new Date(),
                        externalOrderNumber: input.externalOrderNumber?.trim() || undefined,
                        invoiceUrl: input.invoiceUrl || undefined,
                        notes: input.notes?.trim() || undefined,
                    },
                })
            } else {
                const created = await tx.restockOrder.create({
                    data: {
                        supplierId: input.supplierId,
                        status: RestockOrderStatus.RECEIVED,
                        orderedAt: new Date(),
                        receivedAt: new Date(),
                        externalOrderNumber: input.externalOrderNumber?.trim() || null,
                        invoiceUrl: input.invoiceUrl || null,
                        notes: input.notes?.trim() || 'Imported directly from invoice PDF',
                    },
                })
                orderId = created.id
            }

            const existingOrderItems = await tx.restockOrderItem.findMany({
                where: { orderId },
            })

            for (const line of activeLines) {
                const qty = Math.round(line.quantityGrams * 100) / 100
                let targetIngredientId: string
                let targetIngredientName: string

                if (line.action === 'MATCH_EXISTING' && line.matchedIngredientId) {
                    const ing = await tx.ingredient.findUniqueOrThrow({
                        where: { id: line.matchedIngredientId },
                    })
                    const newQty = Math.round((ing.quantity + qty) * 100) / 100

                    await tx.ingredient.update({
                        where: { id: ing.id },
                        data: {
                            quantity: newQty,
                            preferredSupplierId: ing.preferredSupplierId ?? input.supplierId,
                        },
                    })

                    await tx.inventoryTransaction.create({
                        data: {
                            ingredientId: ing.id,
                            delta: qty,
                            previousQty: ing.quantity,
                            newQty,
                            reason: InventoryTransactionReason.RESTOCK,
                            restockOrderId: orderId,
                            notes: `Invoice: ${line.rawDescription}`,
                        },
                    })

                    targetIngredientId = ing.id
                    targetIngredientName = ing.name
                } else {
                    const cleanName = line.newIngredientName!.trim()
                    const existingByName = await tx.ingredient.findUnique({
                        where: { name: cleanName },
                    })

                    if (existingByName) {
                        const newQty = Math.round((existingByName.quantity + qty) * 100) / 100
                        await tx.ingredient.update({
                            where: { id: existingByName.id },
                            data: {
                                quantity: newQty,
                                preferredSupplierId: existingByName.preferredSupplierId ?? input.supplierId,
                            },
                        })
                        await tx.inventoryTransaction.create({
                            data: {
                                ingredientId: existingByName.id,
                                delta: qty,
                                previousQty: existingByName.quantity,
                                newQty,
                                reason: InventoryTransactionReason.RESTOCK,
                                restockOrderId: orderId,
                                notes: `Invoice: ${line.rawDescription}`,
                            },
                        })
                        targetIngredientId = existingByName.id
                        targetIngredientName = existingByName.name
                    } else {
                        const createdIng = await tx.ingredient.create({
                            data: {
                                name: cleanName,
                                quantity: qty,
                                unit: 'g',
                                type: line.newIngredientType ?? RecipeType.STYLE,
                                preferredSupplierId: input.supplierId,
                            },
                        })
                        await tx.inventoryTransaction.create({
                            data: {
                                ingredientId: createdIng.id,
                                delta: qty,
                                previousQty: 0,
                                newQty: qty,
                                reason: InventoryTransactionReason.RESTOCK,
                                restockOrderId: orderId,
                                notes: `New ingredient from invoice: ${line.rawDescription}`,
                            },
                        })
                        targetIngredientId = createdIng.id
                        targetIngredientName = createdIng.name
                    }
                }

                // Learn supplier item mapping for future invoices
                const rawNameTrimmed = line.rawDescription.trim()
                if (rawNameTrimmed) {
                    await tx.supplierItemMapping.upsert({
                        where: {
                            supplierId_supplierItemName: {
                                supplierId: input.supplierId,
                                supplierItemName: rawNameTrimmed,
                            },
                        },
                        update: {
                            ingredientId: targetIngredientId,
                            supplierSku: line.sku?.trim() || undefined,
                        },
                        create: {
                            supplierId: input.supplierId,
                            supplierItemName: rawNameTrimmed,
                            supplierSku: line.sku?.trim() || null,
                            ingredientId: targetIngredientId,
                        },
                    })
                }

                // Update matching draft item or record as a one-off extra item
                const matchingDraftItem = existingOrderItems.find(
                    (i) => i.ingredientId === targetIngredientId
                )
                if (matchingDraftItem) {
                    const updatedReceived = (matchingDraftItem.receivedQty ?? 0) + qty
                    matchingDraftItem.receivedQty = updatedReceived
                    await tx.restockOrderItem.update({
                        where: { id: matchingDraftItem.id },
                        data: {
                            receivedQty: updatedReceived,
                            rawInvoiceDescription: rawNameTrimmed,
                            checkedInCart: true,
                        },
                    })
                } else {
                    await tx.restockOrderItem.create({
                        data: {
                            orderId,
                            ingredientId: targetIngredientId,
                            requestedName: targetIngredientName,
                            requestedQty: qty,
                            receivedQty: qty,
                            rawInvoiceDescription: rawNameTrimmed,
                            isOneOff: Boolean(input.orderId),
                            checkedInCart: true,
                        },
                    })
                }
            }

            return orderId
        })

        revalidatePath('/admin/ingredients')
        revalidatePath('/admin/restock')
        revalidatePath(`/admin/restock/${resultOrderId}`)
        return { success: true, orderId: resultOrderId }
    } catch (error: any) {
        console.error('Failed to reconcile invoice:', error)
        return { error: error?.message || 'Failed to update inventory from invoice.' }
    }
}
