
import * as crypto from 'crypto';

const ALGO = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

// Get 256-bit encryption key from environment
function getKey(): Buffer {
    const secret = process.env.AADHAAR_ENC_KEY || 'default_dev_key_32_bytes_length!';

    if (/^[0-9a-fA-F]{64}$/.test(secret)) {
        return Buffer.from(secret, 'hex');
    }

    return crypto.createHash('sha256').update(secret).digest();
}

// 1. Encrypt sensitive data
export function encryptText(plainText: string): string {
    if (!plainText) return '';

    const iv = crypto.randomBytes(IV_LENGTH);

    const cipher = crypto.createCipheriv(
        ALGO,
        getKey(),
        iv,
    );

    const encrypted = Buffer.concat([
        cipher.update(plainText, 'utf8'),
        cipher.final(),
    ]);

    const tag = cipher.getAuthTag();

    return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

// 2. Decrypt sensitive data
export function decryptText(cipherText: string): string {
    if (!cipherText) return '';

    const parts = cipherText.split(':');

    if (parts.length !== 3) {
        return cipherText;
    }

    const [ivHex, tagHex, dataHex] = parts;

    if (
        !/^[0-9a-f]{24}$/i.test(ivHex) ||
        !/^[0-9a-f]{32}$/i.test(tagHex) ||
        !/^(?:[0-9a-f]{2})*$/i.test(dataHex)
    ) {
        throw new Error('Invalid encrypted data');
    }

    const decipher = crypto.createDecipheriv(
        ALGO,
        getKey(),
        Buffer.from(ivHex, 'hex'),
    );

    decipher.setAuthTag(
        Buffer.from(tagHex, 'hex'),
    );

    const decrypted = Buffer.concat([
        decipher.update(Buffer.from(dataHex, 'hex')),
        decipher.final(),
    ]);

    return decrypted.toString('utf8');
}

// 3. Mask Aadhaar number
export function maskAadhaar(aadhaar: string): string {
    const digits = aadhaar.replace(/\D/g, '');

    if (digits.length !== 12) {
        return 'XXXX-XXXX-XXXX';
    }

    return `XXXX-XXXX-${digits.slice(-4)}`;
}
