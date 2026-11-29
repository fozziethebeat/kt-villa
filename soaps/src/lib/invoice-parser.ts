import { GoogleGenAI, Type } from '@google/genai'
import { RecipeType } from '@/lib/generated/prisma'

const apiKey = process.env.GEMINI_API_KEY
const genAI = apiKey ? new GoogleGenAI({ apiKey }) : null

export type SuggestedLineAction = 'MATCH_EXISTING' | 'CREATE_NEW' | 'IGNORE'

export interface ParsedInvoiceLine {
    rawDescription: string
    sku: string | null
    packSizeText: string | null
    packCount: number
    estimatedGrams: number
    conversionNote: string
    suggestedAction: SuggestedLineAction
    matchedIngredientId: string | null
    suggestedNewIngredientName: string | null
    suggestedRecipeType: RecipeType
    confidence: 'HIGH' | 'MEDIUM' | 'LOW'
}

export interface ParsedInvoiceResult {
    supplierName: string | null
    supplierSlug: 'bramble-berry' | 'crafters-choice' | 'eden-botanicals' | null
    orderNumber: string | null
    orderDate: string | null
    lines: ParsedInvoiceLine[]
}

const invoiceResponseSchema = {
    type: Type.OBJECT,
    properties: {
        supplierName: {
            type: Type.STRING,
            nullable: true,
            description: 'Supplier name found on the invoice (e.g. Bramble Berry, Crafter\'s Choice, Eden Botanicals)',
        },
        supplierSlug: {
            type: Type.STRING,
            nullable: true,
            description: 'One of "bramble-berry", "crafters-choice", "eden-botanicals", or null if not one of these three',
        },
        orderNumber: {
            type: Type.STRING,
            nullable: true,
            description: 'Invoice or order confirmation number',
        },
        orderDate: {
            type: Type.STRING,
            nullable: true,
            description: 'Order date in YYYY-MM-DD format if visible',
        },
        lines: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    rawDescription: {
                        type: Type.STRING,
                        description: 'Exact line item name/description as printed on the invoice',
                    },
                    sku: {
                        type: Type.STRING,
                        nullable: true,
                        description: 'Product SKU or item code if present',
                    },
                    packSizeText: {
                        type: Type.STRING,
                        nullable: true,
                        description: 'Original pack size from the invoice (e.g., "16 oz", "2 lb", "15 mL", "500 g")',
                    },
                    packCount: {
                        type: Type.NUMBER,
                        description: 'Number of packs/units purchased on this line (default 1)',
                    },
                    estimatedGrams: {
                        type: Type.NUMBER,
                        description: 'Total quantity converted to grams (packCount * grams per pack). Use 0 for non-ingredients.',
                    },
                    conversionNote: {
                        type: Type.STRING,
                        description: 'Brief formula showing how grams were calculated (e.g. "2 x 16 oz = 32 oz x 28.35 = 907.2 g")',
                    },
                    suggestedAction: {
                        type: Type.STRING,
                        description: 'One of MATCH_EXISTING, CREATE_NEW, or IGNORE (for shipping, tax, discounts, tools, molds, packaging)',
                    },
                    matchedIngredientId: {
                        type: Type.STRING,
                        nullable: true,
                        description: 'Exact id from the provided existing inventory list if suggestedAction is MATCH_EXISTING, else null',
                    },
                    suggestedNewIngredientName: {
                        type: Type.STRING,
                        nullable: true,
                        description: 'Clean ingredient name (without brand/pack size) if suggestedAction is CREATE_NEW',
                    },
                    suggestedRecipeType: {
                        type: Type.STRING,
                        description: 'BASE (base oils, butters, lye) or STYLE (essential oils, fragrances, clays, flowers, botanicals, colorants)',
                    },
                    confidence: {
                        type: Type.STRING,
                        description: 'HIGH, MEDIUM, or LOW',
                    },
                },
                required: [
                    'rawDescription',
                    'packCount',
                    'estimatedGrams',
                    'conversionNote',
                    'suggestedAction',
                    'suggestedRecipeType',
                    'confidence',
                ],
            },
        },
    },
    required: ['lines'],
}

export async function parseInvoicePdf(params: {
    pdfBuffer: Buffer
    ingredients: { id: string; name: string; unit: string; type: RecipeType }[]
    mappings: { supplierItemName: string; supplierSku: string | null; ingredientId: string }[]
    expectedItems?: { requestedName: string; requestedQty: number; ingredientId: string | null }[]
}): Promise<ParsedInvoiceResult> {
    if (!genAI) {
        throw new Error('GEMINI_API_KEY is not configured')
    }

    const inventoryText = params.ingredients
        .map((i) => `- id="${i.id}" | name="${i.name}" | type=${i.type} | unit=${i.unit}`)
        .join('\n')

    const mappingText =
        params.mappings.length > 0
            ? params.mappings
                  .map(
                      (m) =>
                          `- supplierItem="${m.supplierItemName}"${m.supplierSku ? ` (SKU: ${m.supplierSku})` : ''} -> ingredientId="${m.ingredientId}"`
                  )
                  .join('\n')
            : '(none yet)'

    const expectedText =
        params.expectedItems && params.expectedItems.length > 0
            ? params.expectedItems
                  .map(
                      (e) =>
                          `- "${e.requestedName}" (${e.requestedQty} g)${e.ingredientId ? ` [ingredientId="${e.ingredientId}"]` : ''}`
                  )
                  .join('\n')
            : '(no prior draft — ad-hoc invoice)'

    const systemPrompt = `You are an expert soap-making inventory assistant.
Your job is to parse an uploaded supplier invoice PDF (from Bramble Berry, Crafter's Choice / Wholesale Supplies Plus, or Eden Botanicals) and extract every itemized line so the user can update their soap-making ingredient inventory.

CRITICAL RULES:
1. ALWAYS convert quantities into GRAMS (g):
   - 1 lb = 453.59 g
   - 1 oz (weight) = 28.35 g
   - 1 kg = 1000 g
   - 1 mL essential oil ≈ 0.9 g (note the density assumption in conversionNote)
   - 1 fl oz essential oil ≈ 26.6 g; 1 fl oz carrier/base oil ≈ 27.2 g
   - Multiply by packCount if multiple packs/bottles were ordered on the same line.
   - Round estimatedGrams to 1 decimal place.
2. MATCHING EXISTING INGREDIENTS:
   - First check PREVIOUSLY LEARNED MAPPINGS (exact SKU or supplier item name match).
   - Otherwise match semantically to EXISTING INVENTORY (e.g., "Sodium Hydroxide (Lye) Micro Beads - 2 lb" matches "Lye (NaOH)", "Organic Lavender High Altitude Essential Oil" matches "Lavender Essential Oil").
   - ONLY use a matchedIngredientId that actually appears in EXISTING INVENTORY below.
3. NEW INGREDIENTS (One-off purchases):
   - If a line is a soap-making ingredient (oil, butter, essential oil, fragrance, clay, botanical, dried flower, colorant) that does NOT match any existing inventory item, set suggestedAction="CREATE_NEW" and provide a clean suggestedNewIngredientName (strip brand names like "Crafter's Choice" and pack sizes like "16 oz").
   - Set suggestedRecipeType="BASE" for base oils, butters, waxes, and lye; "STYLE" for essential oils, fragrance oils, absolutes, clays, botanicals, flowers, and colorants.
4. NON-INGREDIENTS:
   - For shipping, sales tax, discounts, promo codes, soap molds, pipettes, bottles, or equipment, set suggestedAction="IGNORE" and estimatedGrams=0.

EXISTING INVENTORY:
${inventoryText}

PREVIOUSLY LEARNED SUPPLIER MAPPINGS:
${mappingText}

EXPECTED ITEMS FROM RESTOCK DRAFT:
${expectedText}
`

    const result = await genAI.models.generateContent({
        model: process.env.GEMINI_TEXT_MODEL || 'gemini-flash-latest',
        contents: [
            {
                role: 'user',
                parts: [
                    { text: systemPrompt },
                    {
                        inlineData: {
                            mimeType: 'application/pdf',
                            data: params.pdfBuffer.toString('base64'),
                        },
                    },
                    {
                        text: 'Extract all itemized entries from this invoice PDF and return valid JSON matching the schema.',
                    },
                ],
            },
        ],
        config: {
            responseMimeType: 'application/json',
            responseSchema: invoiceResponseSchema,
        },
    })

    const responseText = result.candidates?.[0]?.content?.parts?.[0]?.text
    if (!responseText) {
        throw new Error('No response from Gemini while parsing invoice')
    }

    const parsed = JSON.parse(responseText) as ParsedInvoiceResult
    const validIds = new Set(params.ingredients.map((i) => i.id))

    // Sanitize matchedIngredientId so we never reference a hallucinated ID
    parsed.lines = (parsed.lines || []).map((line) => {
        const hasValidMatch = line.matchedIngredientId && validIds.has(line.matchedIngredientId)
        let action: SuggestedLineAction = line.suggestedAction
        if (action === 'MATCH_EXISTING' && !hasValidMatch) {
            action = 'CREATE_NEW'
        }
        return {
            ...line,
            packCount: typeof line.packCount === 'number' && line.packCount > 0 ? line.packCount : 1,
            estimatedGrams: typeof line.estimatedGrams === 'number' && line.estimatedGrams >= 0 ? Math.round(line.estimatedGrams * 10) / 10 : 0,
            suggestedAction: action,
            matchedIngredientId: hasValidMatch ? line.matchedIngredientId : null,
            suggestedRecipeType: line.suggestedRecipeType === RecipeType.BASE ? RecipeType.BASE : RecipeType.STYLE,
        }
    })

    return parsed
}
