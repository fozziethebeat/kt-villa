import Link from 'next/link'
import prisma from '@/lib/prisma'
import { ensureDefaultSuppliers } from '@/lib/suppliers'
import { Button } from '@/components/ui/button'
import { ArrowLeft } from 'lucide-react'
import { InvoiceReconcileClient } from '../InvoiceReconcileClient'

export default async function AdHocInvoiceReceivePage() {
    const [suppliers, ingredients] = await Promise.all([
        ensureDefaultSuppliers(),
        prisma.ingredient.findMany({
            select: { id: true, name: true, quantity: true, unit: true, type: true },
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
                    Import Invoice PDF
                </h1>
                <p className="text-brand-stone mt-2">
                    Upload a supplier PDF invoice to automatically convert quantities to grams and update your inventory.
                </p>
            </div>

            <InvoiceReconcileClient suppliers={suppliers} ingredients={ingredients} />
        </div>
    )
}
