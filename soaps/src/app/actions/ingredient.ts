'use server'

import prisma from '@/lib/prisma'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { InventoryTransactionReason, RecipeType } from '@/lib/generated/prisma'
import { z } from 'zod'

const optionalPositiveNumber = z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform((val) => {
        if (val === null || val === undefined || val === '') return null
        const num = Number(val)
        return Number.isNaN(num) ? NaN : num
    })
    .refine((val) => val === null || (!Number.isNaN(val) && val >= 0), {
        message: 'Must be a non-negative number',
    })

const optionalString = z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
        if (!val) return null
        const trimmed = val.trim()
        return trimmed.length > 0 ? trimmed : null
    })

const ingredientSchema = z.object({
    name: z.string().min(1, 'Name is required'),
    quantity: z.coerce.number().min(0, 'Quantity must be non-negative'),
    unit: z.string().default('g'),
    type: z.nativeEnum(RecipeType).default(RecipeType.BASE),
    notes: optionalString,
    reorderThreshold: optionalPositiveNumber,
    defaultRestockQty: optionalPositiveNumber,
    preferredSupplierId: optionalString,
    supplierProductUrl: optionalString,
})

export type IngredientState = {
    error?: {
        name?: string[]
        quantity?: string[]
        unit?: string[]
        type?: string[]
        notes?: string[]
        reorderThreshold?: string[]
        defaultRestockQty?: string[]
        preferredSupplierId?: string[]
        supplierProductUrl?: string[]
        _form?: string[]
    }
}

export async function createIngredient(prevState: IngredientState, formData: FormData): Promise<IngredientState> {
    const rawData = {
        name: formData.get('name'),
        quantity: formData.get('quantity'),
        unit: formData.get('unit') || 'g',
        type: formData.get('type'),
        notes: formData.get('notes'),
        reorderThreshold: formData.get('reorderThreshold'),
        defaultRestockQty: formData.get('defaultRestockQty'),
        preferredSupplierId: formData.get('preferredSupplierId'),
        supplierProductUrl: formData.get('supplierProductUrl'),
    }

    const result = ingredientSchema.safeParse(rawData)

    if (!result.success) {
        return { error: result.error.flatten().fieldErrors }
    }

    const {
        name,
        quantity,
        unit,
        type,
        notes,
        reorderThreshold,
        defaultRestockQty,
        preferredSupplierId,
        supplierProductUrl,
    } = result.data

    try {
        await prisma.ingredient.create({
            data: {
                name,
                quantity,
                unit,
                type,
                notes,
                reorderThreshold,
                defaultRestockQty,
                preferredSupplierId,
                supplierProductUrl,
            },
        })
    } catch (error: any) {
        if (error.code === 'P2002') {
            return { error: { name: ['Ingredient with this name already exists'] } }
        }
        return { error: { _form: ['Failed to create ingredient'] } }
    }

    revalidatePath('/admin/ingredients')
    revalidatePath('/admin/restock')
    redirect('/admin/ingredients')
}

const updateQuantitySchema = z.object({
    id: z.string().min(1, 'ID is required'),
    quantity: z.coerce.number().min(0, 'Quantity must be non-negative'),
})

export type UpdateQuantityState = {
    success?: boolean
    error?: {
        id?: string[]
        quantity?: string[]
        _form?: string[]
    }
}

export async function updateIngredientQuantity(prevState: UpdateQuantityState, formData: FormData): Promise<UpdateQuantityState> {
    const rawData = {
        id: formData.get('id'),
        quantity: formData.get('quantity'),
    }

    const result = updateQuantitySchema.safeParse(rawData)

    if (!result.success) {
        return { error: result.error.flatten().fieldErrors }
    }

    const { id, quantity } = result.data

    try {
        const existing = await prisma.ingredient.findUnique({ where: { id } })
        if (!existing) {
            return { error: { _form: ['Ingredient not found'] } }
        }

        const delta = quantity - existing.quantity

        await prisma.$transaction([
            prisma.ingredient.update({
                where: { id },
                data: { quantity },
            }),
            ...(delta !== 0
                ? [
                      prisma.inventoryTransaction.create({
                          data: {
                              ingredientId: id,
                              delta,
                              previousQty: existing.quantity,
                              newQty: quantity,
                              reason: InventoryTransactionReason.MANUAL_EDIT,
                              notes: 'Manual quantity update in inventory',
                          },
                      }),
                  ]
                : []),
        ])
    } catch (error: any) {
        return { error: { _form: ['Failed to update quantity'] } }
    }

    revalidatePath('/admin/ingredients')
    revalidatePath('/admin/restock')
    return { success: true }
}

const updateRestockSettingsSchema = z.object({
    id: z.string().min(1, 'ID is required'),
    preferredSupplierId: optionalString,
    reorderThreshold: optionalPositiveNumber,
    defaultRestockQty: optionalPositiveNumber,
    supplierProductUrl: optionalString,
    notes: optionalString,
})

export type UpdateSettingsState = {
    success?: boolean
    error?: string
}

export async function updateIngredientRestockSettings(
    prevState: UpdateSettingsState,
    formData: FormData
): Promise<UpdateSettingsState> {
    const rawData = {
        id: formData.get('id'),
        preferredSupplierId: formData.get('preferredSupplierId'),
        reorderThreshold: formData.get('reorderThreshold'),
        defaultRestockQty: formData.get('defaultRestockQty'),
        supplierProductUrl: formData.get('supplierProductUrl'),
        notes: formData.get('notes'),
    }

    const result = updateRestockSettingsSchema.safeParse(rawData)
    if (!result.success) {
        return { error: 'Please check that thresholds and quantities are valid non-negative numbers.' }
    }

    const { id, preferredSupplierId, reorderThreshold, defaultRestockQty, supplierProductUrl, notes } = result.data

    try {
        await prisma.ingredient.update({
            where: { id },
            data: {
                preferredSupplierId,
                reorderThreshold,
                defaultRestockQty,
                supplierProductUrl,
                notes,
            },
        })
    } catch (error) {
        console.error('Failed to update ingredient settings:', error)
        return { error: 'Failed to save restock settings.' }
    }

    revalidatePath('/admin/ingredients')
    revalidatePath('/admin/restock')
    return { success: true }
}
