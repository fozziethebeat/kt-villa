import Link from 'next/link'
import { notFound } from 'next/navigation'
import prisma from '@/lib/prisma'
import { Button } from '@/components/ui/button'
import { ArrowLeft } from 'lucide-react'
import { RestockOrderDetailClient } from './RestockOrderDetailClient'

export default async function RestockOrderDetailPage({
    params,
}: {
    params: Promise<{ id: string }>
}) {
    const { id } = await params

    const [order, allIngredients] = await Promise.all([
        prisma.restockOrder.findUnique({
            where: { id },
            include: {
                supplier: true,
                items: {
                    include: {
                        ingredient: true,
                    },
                    orderBy: { createdAt: 'asc' },
                },
            },
        }),
        prisma.ingredient.findMany({
            orderBy: { name: 'asc' },
            select: {
                id: true,
                name: true,
                quantity: true,
                unit: true,
                defaultRestockQty: true,
                type: true,
            },
        }),
    ])

    if (!order) {
        notFound()
    }

    return (
        <div className="container mx-auto py-10 px-4 md:px-8">
            <Button variant="ghost" asChild className="mb-4 pl-0 hover:bg-transparent hover:text-primary">
                <Link href="/admin/restock" className="flex items-center gap-2 text-muted-foreground">
                    <ArrowLeft className="h-4 w-4" />
                    Back to Restock Orders
                </Link>
            </Button>

            <RestockOrderDetailClient order={order} allIngredients={allIngredients} />
        </div>
    )
}
