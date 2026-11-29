import Link from 'next/link'
import { notFound } from 'next/navigation'
import prisma from '@/lib/prisma'
import { ensureDefaultSuppliers } from '@/lib/suppliers'
import { Button } from '@/components/ui/button'
import { ArrowLeft } from 'lucide-react'
import { InvoiceReconcileClient } from '../../InvoiceReconcileClient'

export default async function OrderInvoiceReceivePage({
    params,
}: {
    params: Promise<{ id: string }>
}) {
    const { id } = await params

    const [suppliers, ingredients, order] = await Promise.all([
        ensureDefaultSuppliers(),
        prisma.ingredient.findMany({
            select: { id: true, name: true, quantity: true, unit: true, type: true },
            orderBy: { name: 'asc' },
        }),
        prisma.restockOrder.findUnique({
            where: { id },
            include: {
                supplier: true,
                items: {
                    select: {
                        id: true,
                        ingredientId: true,
                        requestedName: true,
                        requestedQty: true,
                    },
                },
            },
        }),
    ])

    if (!order) {
        notFound()
    }

    return (
        <div className="container mx-auto py-10 px-4 md:px-8">
            <div className="mb-6">
                <Button variant="ghost" asChild className="mb-4 pl-0 hover:bg-transparent hover:text-primary">
                    <Link href={`/admin/restock/${order.id}`} className="flex items-center gap-2 text-muted-foreground">
                        <ArrowLeft className="h-4 w-4" />
                        Back to {order.supplier.name} Order
                    </Link>
                </Button>
                <h1 className="text-3xl font-semibold tracking-tight text-brand-warm-brown">
                    Receive Shipment — {order.supplier.name}
                </h1>
                <p className="text-brand-stone mt-2">
                    Upload the PDF invoice for this order to reconcile expected items and any one-off extras into your inventory.
                </p>
            </div>

            <InvoiceReconcileClient
                suppliers={suppliers}
                ingredients={ingredients}
                order={{
                    id: order.id,
                    supplierId: order.supplierId,
                    externalOrderNumber: order.externalOrderNumber,
                    items: order.items,
                }}
            />
        </div>
    )
}
