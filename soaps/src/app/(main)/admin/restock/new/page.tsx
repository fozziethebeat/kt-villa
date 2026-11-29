import Link from 'next/link'
import prisma from '@/lib/prisma'
import { ensureDefaultSuppliers } from '@/lib/suppliers'
import { Button } from '@/components/ui/button'
import { ArrowLeft } from 'lucide-react'
import { NewRestockDraftClient } from './NewRestockDraftClient'

export default async function NewRestockDraftPage({
    searchParams,
}: {
    searchParams: Promise<{ supplier?: string }>
}) {
    const params = await searchParams
    const [suppliers, ingredients] = await Promise.all([
        ensureDefaultSuppliers(),
        prisma.ingredient.findMany({
            include: { preferredSupplier: true },
            orderBy: { name: 'asc' },
        }),
    ])

    return (
        <div className="container mx-auto py-10 px-4 md:px-8">
            <div className="mb-6">
                <Button variant="ghost" asChild className="mb-4 pl-0 hover:bg-transparent hover:text-primary">
                    <Link href="/admin/restock" className="flex items-center gap-2 text-muted-foreground">
                        <ArrowLeft className="h-4 w-4" />
                        Back to Restock Orders
                    </Link>
                </Button>
                <h1 className="text-3xl font-semibold tracking-tight text-brand-warm-brown">
                    Draft Restock Requests
                </h1>
                <p className="text-brand-stone mt-2">
                    Low and out-of-stock ingredients are pre-selected and grouped by supplier. Adjust quantities or assign suppliers, then create your shopping checklists.
                </p>
            </div>

            <NewRestockDraftClient
                suppliers={suppliers}
                ingredients={ingredients}
                initialSupplierSlug={params.supplier}
            />
        </div>
    )
}
