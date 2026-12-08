import { toast as base, type ExternalToast } from 'sonner';

/**
 * Toasts of the review window open bottom-left (over the attempts list): the
 * default top-right spot covers "Liberar notas confirmadas", and a hovered
 * toast never leaves.
 */
const at = (options?: ExternalToast): ExternalToast => ({ position: 'bottom-left', ...options });

export const toast = {
  success: (message: Parameters<typeof base.success>[0], options?: ExternalToast) => base.success(message, at(options)),
  error: (message: Parameters<typeof base.error>[0], options?: ExternalToast) => base.error(message, at(options)),
};
