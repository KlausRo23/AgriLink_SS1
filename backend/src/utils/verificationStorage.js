import crypto from "crypto"
import path from "path"
import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import mongoose from "mongoose"
import sharp from "sharp"
import AppError from "./appError.js"

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"]

const getBucket = () => new mongoose.mongo.GridFSBucket(
    mongoose.connection.db,
    { bucketName: "verificationFiles" }
)

export async function storeVerificationFile(file, { allowPdf = false } = {}) {
    if (!file?.buffer?.length) throw new AppError("Uploaded file is empty", 400)

    let bytes
    let extension
    if (allowPdf && file.mimetype === "application/pdf") {
        if (file.buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
            throw new AppError("Supporting document is not a valid PDF", 400)
        }
        bytes = file.buffer
        extension = "pdf"
    } else {
        if (!IMAGE_TYPES.includes(file.mimetype)) {
            throw new AppError("Only JPEG, PNG or WebP images are allowed", 400)
        }

        try {
            bytes = await sharp(file.buffer, { failOn: "error", limitInputPixels: 24_000_000 })
                .rotate()
                .webp({ quality: 82 })
                .toBuffer()
        } catch {
            throw new AppError("Uploaded file is not a valid image", 400)
        }
        extension = "webp"
    }

    const filename = `${crypto.randomBytes(16).toString("hex")}.${extension}`
    const contentType = extension === "pdf" ? "application/pdf" : "image/webp"
    await pipeline(
        Readable.from([bytes]),
        getBucket().openUploadStream(filename, { metadata: { contentType } })
    )
    return `/uploads/verification/${filename}`
}

export async function deleteVerificationFile(relativePath) {
    if (!relativePath) return
    const bucket = getBucket()
    const files = await bucket.find({ filename: path.basename(relativePath) }).toArray()
    await Promise.all(files.map((file) => bucket.delete(file._id)))
}

export async function readVerificationFile(relativePath) {
    const bucket = getBucket()
    const [file] = await bucket.find({ filename: path.basename(relativePath) }).toArray()
    if (!file) throw new AppError("Verification file not found", 404)

    const chunks = []
    for await (const chunk of bucket.openDownloadStream(file._id)) chunks.push(chunk)
    return { bytes: Buffer.concat(chunks), contentType: file.metadata.contentType }
}
