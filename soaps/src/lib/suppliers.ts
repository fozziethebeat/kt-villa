import prisma from '@/lib/prisma'

export const DEFAULT_SUPPLIERS = [
    {
        name: 'Bramble Berry',
        slug: 'bramble-berry',
        websiteUrl: 'https://www.brambleberry.com/',
        searchUrlTemplate: 'https://www.brambleberry.com/search?q={{query}}',
        notes: 'Small amounts of base oils and decorative additives (dried flowers, botanicals, clays).',
    },
    {
        name: "Crafter's Choice",
        slug: 'crafters-choice',
        websiteUrl: 'https://www.crafters-choice.com/',
        searchUrlTemplate: 'https://www.crafters-choice.com/search?q={{query}}',
        notes: 'Large amounts of base oils and Lye (NaOH).',
    },
    {
        name: 'Eden Botanicals',
        slug: 'eden-botanicals',
        websiteUrl: 'https://www.edenbotanicals.com/',
        searchUrlTemplate: 'https://www.edenbotanicals.com/catalogsearch/result/?q={{query}}',
        notes: 'Primary supplier for essential oils and aromatics.',
    },
] as const

/**
 * Ensures the three primary suppliers exist in the database (idempotent).
 * Returns all suppliers ordered by name.
 */
export async function ensureDefaultSuppliers() {
    const existing = await prisma.supplier.findMany({
        orderBy: { name: 'asc' },
    })

    if (existing.length >= DEFAULT_SUPPLIERS.length) {
        return existing
    }

    for (const sup of DEFAULT_SUPPLIERS) {
        await prisma.supplier.upsert({
            where: { slug: sup.slug },
            update: {},
            create: {
                name: sup.name,
                slug: sup.slug,
                websiteUrl: sup.websiteUrl,
                searchUrlTemplate: sup.searchUrlTemplate,
                notes: sup.notes,
            },
        })
    }

    return prisma.supplier.findMany({
        orderBy: { name: 'asc' },
    })
}

/**
 * Builds a clickable shopping URL for a given ingredient/item at a supplier.
 * Uses the direct product URL if available, otherwise falls back to the
 * supplier's search URL template or homepage.
 */
export function buildSupplierItemUrl(
    supplier: { websiteUrl: string; searchUrlTemplate: string | null },
    itemName: string,
    directProductUrl?: string | null
): string {
    if (directProductUrl && directProductUrl.trim().length > 0) {
        return directProductUrl.trim()
    }
    if (supplier.searchUrlTemplate) {
        return supplier.searchUrlTemplate.replace('{{query}}', encodeURIComponent(itemName))
    }
    return supplier.websiteUrl
}

/**
 * Helper to determine if an ingredient is treated as infinite (e.g., Distilled Water).
 */
export function isInfiniteIngredient(name: string): boolean {
    return name.toLowerCase().includes('distilled water')
}

export type StockStatus = 'INFINITE' | 'OUT' | 'LOW' | 'OK'

export function getIngredientStockStatus(ingredient: {
    name: string
    quantity: number
    reorderThreshold: number | null
}): StockStatus {
    if (isInfiniteIngredient(ingredient.name)) {
        return 'INFINITE'
    }
    if (ingredient.quantity <= 0) {
        return 'OUT'
    }
    if (ingredient.reorderThreshold !== null && ingredient.quantity <= ingredient.reorderThreshold) {
        return 'LOW'
    }
    return 'OK'
}
