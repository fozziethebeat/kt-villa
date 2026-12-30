'use client'

import { useState, useActionState, useTransition, useRef } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Beaker, Droplets, Sparkles, Loader2, ImageIcon, Trash2, KeyRound, Copy, Check, History, Pencil, Camera, Upload, X } from 'lucide-react'
import { updateBatch, generateBatchImage, selectBatchImage, deleteBatch, uploadBatchPhoto, removeBatchPhoto } from '@/app/actions/batch'
import { formatDate } from '@/lib/utils'
// @ts-ignore
import { useFormStatus } from 'react-dom'

function SaveButton() {
    const { pending } = useFormStatus()
    return (
        <Button type="submit" disabled={pending} size="sm" className="bg-brand-warm-brown hover:bg-brand-warm-brown/90 text-brand-cream">
            {pending ? 'Saving...' : 'Save Changes'}
        </Button>
    )
}

interface BatchRecipe {
    id: string
    name: string
    ingredients: any[]
}

interface BatchImageData {
    id: string
    imageUrl: string
    prompt: string | null
    version: number
    createdAt: string
}

interface BatchData {
    id: string
    name: string
    baseRecipeId: string
    styleRecipeId: string | null
    startedAt: string
    cutAt: string | null
    readyAt: string | null
    numBars: number | null
    imageUrl: string | null
    photoUrl: string | null
    notes: string | null
    status: string
    magicCodeId: string | null
    scale: number
    createdAt: string
    updatedAt: string
    baseRecipe: BatchRecipe
    styleRecipe: BatchRecipe | null
    images: BatchImageData[]
}

const STATUS_OPTIONS = [
    { value: 'STARTED', label: 'Started', color: 'bg-brand-terracotta-light text-brand-terracotta' },
    { value: 'CURING', label: 'Curing', color: 'bg-brand-sage-light text-brand-sage' },
    { value: 'READY', label: 'Ready', color: 'bg-brand-rose-light text-brand-rose' },
    { value: 'ARCHIVED', label: 'Archived', color: 'bg-brand-linen text-brand-stone' },
]

export function BatchDetail({ batch }: { batch: BatchData }) {
    const [updateState, updateAction] = useActionState(updateBatch, { message: '' })
    const [notes, setNotes] = useState(batch.notes || '')
    const [numBars, setNumBars] = useState(batch.numBars?.toString() || '')
    const [status, setStatus] = useState(batch.status)

    // Real soap photo upload
    const [photoUrl, setPhotoUrl] = useState(batch.photoUrl || '')
    const [isUploadingPhoto, startPhotoTransition] = useTransition()
    const [photoError, setPhotoError] = useState('')
    const photoInputRef = useRef<HTMLInputElement>(null)

    // AI label image generation
    const [imagePrompt, setImagePrompt] = useState('')
    const [isGenerating, startTransition] = useTransition()
    const [imageError, setImageError] = useState('')
    const [generatedImageUrl, setGeneratedImageUrl] = useState(batch.imageUrl || '')
    const [imageHistory, setImageHistory] = useState<BatchImageData[]>(batch.images)
    const [isSelectingImage, startSelectTransition] = useTransition()

    const [isDeleting, setIsDeleting] = useState(false)
    const [copied, setCopied] = useState(false)

    /**
     * Resize and compress the selected image client-side before sending to the
     * Server Action so large smartphone photos stay well under Next.js (1MB default)
     * and Vercel serverless (4.5MB hard cap) request body limits.
     */
    const preparePhotoForUpload = async (file: File): Promise<File> => {
        const MAX_WIDTH = 1600
        const MAX_HEIGHT = 2000
        const QUALITY = 0.86

        const objectUrl = URL.createObjectURL(file)
        try {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
                const el = new Image()
                el.onload = () => resolve(el)
                el.onerror = () => reject(new Error('Could not decode image in browser'))
                el.src = objectUrl
            })

            let { naturalWidth: width, naturalHeight: height } = img
            if (width > MAX_WIDTH || height > MAX_HEIGHT) {
                const ratio = Math.min(MAX_WIDTH / width, MAX_HEIGHT / height)
                width = Math.round(width * ratio)
                height = Math.round(height * ratio)
            }

            const canvas = document.createElement('canvas')
            canvas.width = width
            canvas.height = height
            const ctx = canvas.getContext('2d')
            if (!ctx) return file

            ctx.drawImage(img, 0, 0, width, height)

            const blob = await new Promise<Blob | null>((resolve) =>
                canvas.toBlob(resolve, 'image/jpeg', QUALITY)
            )
            if (!blob) return file

            const baseName = file.name.replace(/\.[^.]+$/, '') || 'soap-photo'
            return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' })
        } catch {
            // Fall back to original file if browser canvas decoding fails
            return file
        } finally {
            URL.revokeObjectURL(objectUrl)
        }
    }

    const handlePhotoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0]
        if (!file) return
        setPhotoError('')

        startPhotoTransition(async () => {
            try {
                const preparedFile = await preparePhotoForUpload(file)
                const formData = new FormData()
                formData.append('photo', preparedFile)

                const result = await uploadBatchPhoto(batch.id, formData)
                if (result.success && result.photoUrl) {
                    setPhotoUrl(result.photoUrl)
                } else {
                    setPhotoError(result.error || 'Failed to upload photo')
                }
            } catch (err) {
                console.error('Photo upload error:', err)
                setPhotoError('Upload failed — the image may be too large or the connection was interrupted. Please try again.')
            } finally {
                if (photoInputRef.current) {
                    photoInputRef.current.value = ''
                }
            }
        })
    }

    const handleRemovePhoto = () => {
        if (!confirm('Remove the uploaded soap photo? The landing page will fall back to the AI label image until a new photo is uploaded.')) return
        setPhotoError('')
        startPhotoTransition(async () => {
            const result = await removeBatchPhoto(batch.id)
            if (result.success) {
                setPhotoUrl('')
            } else {
                setPhotoError(result.error || 'Failed to remove photo')
            }
        })
    }

    const signupUrl = batch.magicCodeId
        ? `${typeof window !== 'undefined' ? window.location.origin : ''}/signup?magicCode=${batch.magicCodeId}`
        : ''

    const handleCopy = async (text: string) => {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
    }

    const handleGenerateImage = () => {
        if (!imagePrompt.trim()) return
        setImageError('')
        startTransition(async () => {
            const result = await generateBatchImage(batch.id, imagePrompt)
            if (result.success && result.imageUrl) {
                setGeneratedImageUrl(result.imageUrl)
                // Prepend new image to front of history
                const nextVersion = (imageHistory[0]?.version ?? 0) + 1
                setImageHistory(prev => [{
                    id: `temp-${nextVersion}`,
                    imageUrl: result.imageUrl!,
                    prompt: imagePrompt,
                    version: nextVersion,
                    createdAt: new Date().toISOString(),
                }, ...prev])
            } else {
                setImageError(result.error || 'Failed to generate image')
            }
        })
    }

    const handleSelectImage = (image: BatchImageData) => {
        startSelectTransition(async () => {
            const result = await selectBatchImage(batch.id, image.id)
            if (result.success && result.imageUrl) {
                setGeneratedImageUrl(result.imageUrl)
            }
        })
    }

    const handleDelete = async () => {
        if (!confirm('Are you sure you want to delete this batch? This cannot be undone.')) return
        setIsDeleting(true)
        await deleteBatch(batch.id)
    }

    const currentStatus = STATUS_OPTIONS.find(s => s.value === status) || STATUS_OPTIONS[0]

    return (
        <div className="space-y-6">
            {/* Header & Status */}
            <div className="flex items-start justify-between">
                <div>
                    <h1 className="text-3xl font-semibold tracking-tight text-brand-warm-brown">{batch.name}</h1>
                    <p className="text-brand-stone mt-1">
                        Started {formatDate(batch.startedAt)}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Badge className={currentStatus.color}>
                        {currentStatus.label}
                    </Badge>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:text-destructive"
                        onClick={handleDelete}
                        disabled={isDeleting}
                    >
                        <Trash2 className="h-4 w-4" />
                    </Button>
                </div>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
                {/* Left Column — Info & Edit */}
                <div className="space-y-6">
                    {/* Recipes */}
                    <Card className="border-border">
                        <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
                            <CardTitle className="text-base text-brand-warm-brown">Recipes & Ingredients</CardTitle>
                            {batch.scale !== 1.0 && (
                                <Badge className="bg-brand-terracotta text-brand-cream border-none text-xs font-semibold px-2.5 py-0.5">
                                    Large Mold (1.4x Scaled)
                                </Badge>
                            )}
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {(() => {
                                let baseIngredients = [
                                    ...(batch.baseRecipe.ingredients as any[] || []),
                                    { name: "Water", quantity: 192, unit: "g" },
                                    { name: "Lye", quantity: 87, unit: "g" }
                                ]
                                const scale = batch.scale || 1.0
                                if (scale !== 1.0) {
                                    baseIngredients = baseIngredients.map(ing => {
                                        const rawQty = Number(ing.quantity)
                                        const scaledQty = isNaN(rawQty) ? ing.quantity : Math.ceil(rawQty * scale)
                                        return {
                                            ...ing,
                                            quantity: scaledQty
                                        }
                                    })
                                }
                                const baseTotalWeight = baseIngredients.reduce((sum, ing) => sum + (Number(ing.quantity) || 0), 0)
                                return (
                                    <div className="p-3 rounded-md bg-brand-cream/50">
                                        <div className="flex items-center gap-3 mb-2">
                                            <Beaker className="h-5 w-5 text-brand-terracotta shrink-0" />
                                            <div>
                                                <p className="text-sm font-semibold text-brand-warm-brown">Base: {batch.baseRecipe.name}</p>
                                                <p className="text-xs text-brand-stone/85">
                                                    Total weight: {baseTotalWeight.toFixed(1)}g
                                                </p>
                                            </div>
                                        </div>
                                        <div className="border border-border/80 rounded-md divide-y divide-border bg-white overflow-hidden mt-2">
                                            {baseIngredients.map((ing: any, idx: number) => (
                                                <div key={idx} className="flex justify-between items-center px-3 py-2 text-xs hover:bg-brand-cream/10">
                                                    <span className="font-medium text-brand-warm-brown">{ing.name}</span>
                                                    <span className="text-brand-stone font-mono">{ing.quantity} {ing.unit || 'g'}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )
                            })()}

                            {batch.styleRecipe && (() => {
                                let styleIngredients = batch.styleRecipe.ingredients as any[] || []
                                const scale = batch.scale || 1.0
                                if (scale !== 1.0) {
                                    styleIngredients = styleIngredients.map(ing => {
                                        const rawQty = Number(ing.quantity)
                                        const scaledQty = isNaN(rawQty) ? ing.quantity : Math.ceil(rawQty * scale)
                                        return {
                                            ...ing,
                                            quantity: scaledQty
                                        }
                                    })
                                }
                                const styleTotalWeight = styleIngredients.reduce((sum, ing) => sum + (Number(ing.quantity) || 0), 0)
                                return (
                                    <div className="p-3 rounded-md bg-brand-cream/50">
                                        <div className="flex items-center justify-between gap-3 mb-2">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <Droplets className="h-5 w-5 text-brand-rose shrink-0" />
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-brand-warm-brown truncate">Style: {batch.styleRecipe.name}</p>
                                                    <p className="text-xs text-brand-stone/85">
                                                        Total weight: {styleTotalWeight.toFixed(1)}g
                                                    </p>
                                                </div>
                                            </div>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                asChild
                                                className="h-7 px-2.5 text-xs shrink-0 border-brand-terracotta/25 text-brand-terracotta hover:bg-brand-terracotta-light"
                                            >
                                                <Link href={`/admin/recipes/${batch.styleRecipe.id}/edit?from=/admin/batches/${batch.id}`}>
                                                    <Pencil className="mr-1 h-3 w-3" />
                                                    Edit Recipe
                                                </Link>
                                            </Button>
                                        </div>
                                        <div className="border border-border/80 rounded-md divide-y divide-border bg-white overflow-hidden mt-2">
                                            {styleIngredients.map((ing: any, idx: number) => (
                                                <div key={idx} className="flex justify-between items-center px-3 py-2 text-xs hover:bg-brand-cream/10">
                                                    <span className="font-medium text-brand-warm-brown">{ing.name}</span>
                                                    <span className="text-brand-stone font-mono">{ing.quantity} {ing.unit || 'g'}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )
                            })()}
                        </CardContent>
                    </Card>

                    {/* Invite Code */}
                    {batch.magicCodeId && (
                        <Card className="border-brand-terracotta/20 bg-brand-terracotta-light/30">
                            <CardHeader>
                                <CardTitle className="text-base flex items-center gap-2 text-brand-warm-brown">
                                    <KeyRound className="h-4 w-4 text-brand-terracotta" />
                                    Invite Code
                                </CardTitle>
                                <CardDescription className="text-brand-stone">
                                    Share this code with soap recipients so they can sign up and automatically get this batch in their collection.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                <div className="flex items-center gap-2">
                                    <code className="flex-1 bg-white border border-brand-terracotta/20 rounded-md px-3 py-2 text-sm font-mono text-brand-terracotta select-all">
                                        {batch.magicCodeId}
                                    </code>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="shrink-0 border-brand-terracotta/20 text-brand-terracotta hover:bg-brand-terracotta-light"
                                        onClick={() => handleCopy(batch.magicCodeId!)}
                                    >
                                        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                                    </Button>
                                </div>
                                <div className="text-xs text-brand-stone">
                                    <span className="font-medium">Signup link:</span>
                                    <button
                                        className="block w-full text-left text-brand-terracotta hover:text-brand-warm-brown underline underline-offset-2 mt-1 break-all cursor-pointer"
                                        onClick={() => handleCopy(signupUrl)}
                                    >
                                        {signupUrl || '(loading...)'}
                                    </button>
                                </div>
                            </CardContent>
                        </Card>
                    )}

                    {/* Edit Form */}
                    <Card className="border-border">
                        <CardHeader>
                            <CardTitle className="text-base text-brand-warm-brown">Batch Details</CardTitle>
                            <CardDescription className="text-brand-stone">Update status, bar count, and notes.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form action={updateAction} className="space-y-4">
                                <input type="hidden" name="id" value={batch.id} />

                                {/* Status */}
                                <div>
                                    <label className="block text-sm font-medium text-brand-warm-brown mb-1.5">Status</label>
                                    <select
                                        name="status"
                                        value={status}
                                        onChange={(e) => setStatus(e.target.value)}
                                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                                    >
                                        {STATUS_OPTIONS.map(opt => (
                                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                                        ))}
                                    </select>
                                </div>

                                {/* Number of Bars */}
                                <div>
                                    <label htmlFor="num-bars" className="block text-sm font-medium text-brand-warm-brown mb-1.5">
                                        Number of Bars
                                    </label>
                                    <Input
                                        type="number"
                                        name="numBars"
                                        id="num-bars"
                                        min="0"
                                        placeholder="Set after cutting..."
                                        value={numBars}
                                        onChange={(e) => setNumBars(e.target.value)}
                                        className="w-32"
                                    />
                                    <p className="text-xs text-brand-stone mt-1">
                                        Set this after the initial 2-day cure when you cut the batch into bars.
                                    </p>
                                </div>

                                {/* Notes */}
                                <div>
                                    <label htmlFor="batch-notes" className="block text-sm font-medium text-brand-warm-brown mb-1.5">Notes</label>
                                    <textarea
                                        name="notes"
                                        id="batch-notes"
                                        className="flex min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                        placeholder="Anything notable about this batch..."
                                        rows={4}
                                        value={notes}
                                        onChange={(e) => setNotes(e.target.value)}
                                    />
                                </div>

                                {updateState?.message && (
                                    <p className={`text-sm ${(updateState as any)?.success ? 'text-brand-sage' : 'text-red-500'}`}>
                                        {(updateState as any)?.success ? 'Saved successfully!' : updateState.message}
                                    </p>
                                )}

                                <div className="flex justify-end">
                                    <SaveButton />
                                </div>
                            </form>
                        </CardContent>
                    </Card>
                </div>

                {/* Right Column — Real Soap Photo & AI Label Artwork */}
                <div className="space-y-6">
                    {/* Real Soap Photo (Primary Landing Page Image) */}
                    <Card id="soap-photo" className="border-border scroll-mt-24">
                        <CardHeader>
                            <CardTitle className="text-base flex items-center gap-2 text-brand-warm-brown">
                                <Camera className="h-4 w-4 text-mineral-moss" />
                                Real Soap Photo
                            </CardTitle>
                            <CardDescription className="text-brand-stone">
                                Shown as the primary photo on the landing page and collections. Your AI label artwork stays preserved below.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <input
                                ref={photoInputRef}
                                type="file"
                                accept="image/*"
                                onChange={handlePhotoUpload}
                                className="hidden"
                                disabled={isUploadingPhoto}
                            />

                            {photoUrl ? (
                                <div className="space-y-3">
                                    <div className="overflow-hidden border border-border bg-secondary">
                                        <img
                                            src={photoUrl}
                                            alt={`${batch.name} real soap photo`}
                                            className="w-full aspect-[4/5] object-cover"
                                        />
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() => photoInputRef.current?.click()}
                                            disabled={isUploadingPhoto}
                                            className="flex-1"
                                        >
                                            {isUploadingPhoto ? (
                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                            ) : (
                                                <Upload className="mr-2 h-4 w-4" />
                                            )}
                                            Replace Photo
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            onClick={handleRemovePhoto}
                                            disabled={isUploadingPhoto}
                                            className="text-destructive hover:text-destructive"
                                        >
                                            <X className="mr-1 h-4 w-4" />
                                            Remove
                                        </Button>
                                    </div>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => photoInputRef.current?.click()}
                                    disabled={isUploadingPhoto}
                                    className="w-full aspect-[4/3] border border-dashed border-border hover:border-foreground bg-secondary/40 hover:bg-secondary/70 transition-colors duration-150 flex flex-col items-center justify-center gap-2 px-6 text-center cursor-pointer"
                                >
                                    {isUploadingPhoto ? (
                                        <>
                                            <Loader2 className="h-8 w-8 text-mineral-moss animate-spin" />
                                            <p className="text-sm font-medium text-foreground">Uploading &amp; optimizing photo...</p>
                                        </>
                                    ) : (
                                        <>
                                            <Upload className="h-8 w-8 text-muted-foreground" />
                                            <p className="text-sm font-medium text-foreground">Upload a photo of this batch</p>
                                            <p className="text-xs text-muted-foreground">JPG, PNG, or WebP · Auto-oriented for portrait display</p>
                                        </>
                                    )}
                                </button>
                            )}

                            {photoError && (
                                <p className="text-destructive text-xs">{photoError}</p>
                            )}
                        </CardContent>
                    </Card>

                    {/* Current AI Label Image */}
                    <Card className="border-border">
                        <CardHeader>
                            <CardTitle className="text-base flex items-center gap-2 text-brand-warm-brown">
                                <ImageIcon className="h-4 w-4" />
                                AI Batch Label Artwork
                            </CardTitle>
                            <CardDescription className="text-brand-stone">
                                Distinct label art for this batch. Shown on the batch detail page (and as a fallback until a real photo is uploaded).
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {generatedImageUrl ? (
                                <div className="rounded-lg overflow-hidden border border-border bg-brand-cream">
                                    <img
                                        src={generatedImageUrl}
                                        alt={batch.name}
                                        className="w-full aspect-square object-cover"
                                    />
                                </div>
                            ) : (
                                <div className="aspect-square w-full rounded-lg border-2 border-dashed border-brand-terracotta/20 flex flex-col items-center justify-center bg-brand-cream/30">
                                    <ImageIcon className="h-12 w-12 text-brand-terracotta/20 mb-3" />
                                    <p className="text-sm text-brand-stone">No image yet</p>
                                    <p className="text-xs text-brand-stone/60">Generate one below</p>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Image History */}
                    {imageHistory.length > 0 && (
                        <Card className="border-border">
                            <CardHeader>
                                <CardTitle className="text-base flex items-center gap-2 text-brand-warm-brown">
                                    <History className="h-4 w-4 text-brand-terracotta" />
                                    Image History
                                </CardTitle>
                                <CardDescription className="text-brand-stone">
                                    Click a previous image to set it as the active batch image.
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="grid grid-cols-3 gap-2">
                                    {imageHistory.map((image) => {
                                        const isActive = image.imageUrl === generatedImageUrl
                                        return (
                                            <button
                                                key={image.id}
                                                onClick={() => handleSelectImage(image)}
                                                disabled={isSelectingImage || isActive}
                                                className={`relative group rounded-md overflow-hidden border-2 transition-all aspect-square ${isActive
                                                        ? 'border-brand-terracotta ring-2 ring-brand-terracotta/30'
                                                        : 'border-border hover:border-brand-terracotta/50 cursor-pointer'
                                                    }`}
                                                title={image.prompt || `Version ${image.version}`}
                                            >
                                                <img
                                                    src={image.imageUrl}
                                                    alt={`Version ${image.version}`}
                                                    className="w-full h-full object-cover"
                                                />
                                                <div className={`absolute inset-0 flex items-end justify-center pb-1 bg-gradient-to-t from-black/50 to-transparent transition-opacity ${isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                                                    }`}>
                                                    <span className="text-white text-xs font-medium">
                                                        {isActive ? '✓ Active' : `v${image.version}`}
                                                    </span>
                                                </div>
                                            </button>
                                        )
                                    })}
                                </div>
                            </CardContent>
                        </Card>
                    )}

                    {/* AI Image Generator */}
                    <Card className="border-border">
                        <CardHeader>
                            <CardTitle className="text-base flex items-center gap-2 text-brand-warm-brown">
                                <Sparkles className="h-4 w-4 text-brand-terracotta" />
                                Generate AI Image
                            </CardTitle>
                            <CardDescription className="text-brand-stone">
                                Describe the image you want for this batch. Each generation creates a new version you can switch between.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            <textarea
                                value={imagePrompt}
                                onChange={(e) => setImagePrompt(e.target.value)}
                                className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                                placeholder={`e.g. A beautiful artisan soap bar with ${batch.styleRecipe?.name || 'natural'} design, studio lighting, minimalist background`}
                                rows={3}
                            />
                            <Button
                                onClick={handleGenerateImage}
                                disabled={isGenerating || !imagePrompt.trim()}
                                className="w-full bg-brand-terracotta-light text-brand-terracotta hover:bg-brand-terracotta hover:text-white"
                                variant="secondary"
                            >
                                {isGenerating ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        Generating...
                                    </>
                                ) : (
                                    <>
                                        <Sparkles className="mr-2 h-4 w-4" />
                                        {imageHistory.length > 0 ? 'Generate New Version' : 'Generate Image'}
                                    </>
                                )}
                            </Button>
                            {imageError && (
                                <p className="text-red-500 text-xs">{imageError}</p>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    )
}
