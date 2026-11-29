import Link from 'next/link'
import prisma from '@/lib/prisma'
import { Button } from '@/components/ui/button'
import { Plus, ShoppingCart, FileUp } from 'lucide-react'
import { ensureDefaultSuppliers, getIngredientStockStatus } from '@/lib/suppliers'
import { IngredientsTable } from './IngredientsTable'

export default async function IngredientsPage() {
    const [suppliers, ingredients] = await Promise.all([
        ensureDefaultSuppliers(),
        prisma.ingredient.findMany({
            include: { preferredSupplier: true },
            orderBy: { name: 'asc' },
        }),
    ])

    const lowOrOutCount = ingredients.filter((ing) => {
        const status = getIngredientStockStatus(ing)
        return status === 'OUT' || status === 'LOW'
    }).length

    return (
        <div className="container mx-auto py-10 px-4 md:px-8">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
                <div>
                    <h1 className="text-3xl font-semibold tracking-tight text-brand-warm-brown">
                        Ingredients Inventory
                    </h1>
                    <p className="text-brand-stone mt-2">
                        Manage your soap making ingredients, stock levels, low-stock thresholds, and preferred suppliers.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button asChild variant="outline">
                        <Link href="/admin/restock/receive">
                            <FileUp className="mr-2 h-4 w-4" /> Import Invoice PDF
                        </Link>
                    </Button>
                    <Button asChild variant="outline">
                        <Link href="/admin/restock/new">
                            <ShoppingCart className="mr-2 h-4 w-4" />
                            Draft Restock{lowOrOutCount > 0 ? ` (${lowOrOutCount} low)` : ''}
                        </Link>
                    </Button>
                    <Button asChild className="bg-brand-warm-brown hover:bg-brand-warm-brown/90 text-brand-cream">
                        <Link href="/admin/ingredients/new">
                            <Plus className="mr-2 h-4 w-4" /> Add Ingredient
                        </Link>
                    </Button>
                </div>
            </div>

            <IngredientsTable ingredients={ingredients} suppliers={suppliers} />
        </div>
    )
}
