import { timingSafeEqual } from "node:crypto"

export function verifyInternalKey(req, res, next) {
    const expected = Buffer.from(process.env.INTERNAL_API_KEY || "")
    const provided = Buffer.from(req.get("x-internal-key") || "")

    if (!expected.length || expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
        return res.status(401).json({ success: false, message: "Not authorized", data: null })
    }
    return next()
}
