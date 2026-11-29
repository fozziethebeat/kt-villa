import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { hasRole } from '@/lib/auth-check'
import { parseInvoicePdf } from '@/lib/invoice-parser'
import { uploadInvoicePdf } from '@/lib/storage'

export async function POST(req: NextRequest) {
    const isAdmin = await hasRole(['admin'])
    if (!isAdmin) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
    }

    try {
        const formData = await req.formData()
        const file = formData.get('file')
        const orderId = formData.get('orderId')?.toString() || null
        const supplierIdParam = formData.get('supplierId')?.toString() || null

        if (!file || !(file instanceof File)) {
            return NextResponse.json({ error: 'Please upload a PDF invoice file.' }, { status: 400 })
        }

        if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
            return NextResponse.json({ error: 'Only PDF invoice files are supported.' }, { status: 400 })
        }

        if (file.size > 15 * 1024 * 1024) {
            return NextResponse.json({ error: 'PDF file must be under 15 MB.' }, { status: 400 })
        }

        const arrayBuffer = await file.arrayBuffer()
        const pdfBuffer = Buffer.from(arrayBuffer)

        const order = orderId
            ? await prisma.restockOrder.findUnique({
                  where: { id: orderId },
                  include: { items: true },
              })
            : null

        const effectiveSupplierId = order?.supplierId || supplierIdParam

        const [ingredients, mappings] = await Promise.all([
            prisma.ingredient.findMany({
                select: { id: true, name: true, unit: true, type: true },
                orderBy: { name: 'asc' },
            }),
            prisma.supplierItemMapping.findMany({
                where: effectiveSupplierId ? { supplierId: effectiveSupplierId } : undefined,
                select: {
                    supplierItemName: true,
                    supplierSku: true,
                    ingredientId: true,
                },
            }),
        ])

        const safeFileName = `${orderId || 'adhoc'}_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
        const [invoiceUrl, parsed] = await Promise.all([
            uploadInvoicePdf(pdfBuffer, safeFileName),
            parseInvoicePdf({
                pdfBuffer,
                ingredients,
                mappings,
                expectedItems: order?.items.map((item) => ({
                    requestedName: item.requestedName,
                    requestedQty: item.requestedQty,
                    ingredientId: item.ingredientId,
                })),
            }),
        ])

        return NextResponse.json({
            invoiceUrl,
            parsed,
        })
    } catch (error: any) {
        console.error('Invoice parse error:', error)
        return NextResponse.json(
            { error: error?.message || 'Failed to parse invoice PDF.' },
            { status: 500 }
        )
    }
}
