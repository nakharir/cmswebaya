import { apiClient } from './client';
import {
  EcommerceCategory,
  EcommerceProduct,
  EcommerceProductImage,
  ProductListParams,
  ProductCreatePayload,
  ProductUpdatePayload,
  CategoryCreatePayload,
  CategoryUpdatePayload,
  LaravelResourceCollection,
  EcommerceOrder,
  OrderListParams,
  AdminNotification,
  AdminNotificationListResponse,
  DashboardStatsResponse,
} from '@/types/ecommerce';

export const ecommerceService = {
  /**
   * Get public category catalog
   * GET /api/ecommerce/categories
   */
  async getCategories(): Promise<EcommerceCategory[]> {
    const response = await apiClient.get('/ecommerce/categories');
    // Laravel returns { data: [...] } for AnonymousResourceCollection or [...]
    return response.data?.data ?? response.data ?? [];
  },

  /**
   * Get admin category list (if admin access is available)
   * GET /api/ecommerce/admin/categories
   */
  async getAdminCategories(): Promise<EcommerceCategory[]> {
    try {
      const response = await apiClient.get('/ecommerce/admin/categories');
      return response.data?.data ?? response.data ?? [];
    } catch {
      // Fallback to public categories
      return this.getCategories();
    }
  },

  /**
   * Create category (admin)
   * POST /api/ecommerce/admin/categories
   */
  async createCategory(payload: CategoryCreatePayload): Promise<EcommerceCategory> {
    const response = await apiClient.post('/ecommerce/admin/categories', payload);
    return response.data?.data ?? response.data;
  },

  /**
   * Update category (admin)
   * PUT /api/ecommerce/admin/categories/{id}
   */
  async updateCategory(id: number, payload: CategoryUpdatePayload): Promise<EcommerceCategory> {
    const response = await apiClient.put(`/ecommerce/admin/categories/${id}`, payload);
    return response.data?.data ?? response.data;
  },

  /**
   * Delete category (admin)
   * DELETE /api/ecommerce/admin/categories/{id}
   */
  async deleteCategory(id: number): Promise<{ message: string }> {
    const response = await apiClient.delete(`/ecommerce/admin/categories/${id}`);
    return response.data;
  },

  /**
   * Get paginated products
   * GET /api/ecommerce/products
   */
  async getProducts(params?: ProductListParams): Promise<LaravelResourceCollection<EcommerceProduct>> {
    const response = await apiClient.get('/ecommerce/products', {
      params,
    });
    // Response has { data: [...], links: {...}, meta: {...} }
    return response.data;
  },

  /**
   * Get single product by slug (public)
   * GET /api/ecommerce/products/{slug}
   */
  async getProductBySlug(slug: string): Promise<EcommerceProduct> {
    const response = await apiClient.get(`/ecommerce/products/${slug}`);
    return response.data?.data ?? response.data;
  },

  /**
   * Get single product for admin by ID
   * GET /api/ecommerce/admin/products/{id}
   */
  async getAdminProduct(id: number): Promise<EcommerceProduct> {
    const response = await apiClient.get(`/ecommerce/admin/products/${id}`);
    return response.data?.data ?? response.data;
  },

  /**
   * Create new product (admin)
   * POST /api/ecommerce/admin/products
   */
  async createProduct(payload: ProductCreatePayload): Promise<EcommerceProduct> {
    const response = await apiClient.post('/ecommerce/admin/products', payload);
    return response.data?.data ?? response.data;
  },

  /**
   * Update existing product (admin)
   * PUT /api/ecommerce/admin/products/{id}
   */
  async updateProduct(id: number, payload: ProductUpdatePayload): Promise<EcommerceProduct> {
    const response = await apiClient.put(`/ecommerce/admin/products/${id}`, payload);
    return response.data?.data ?? response.data;
  },

  /**
   * Delete product (admin)
   * DELETE /api/ecommerce/admin/products/{id}
   */
  async deleteProduct(id: number): Promise<{ message: string }> {
    const response = await apiClient.delete(`/ecommerce/admin/products/${id}`);
    return response.data;
  },

  /**
   * Get all images of a product
   * GET /api/ecommerce/admin/products/{productId}/images
   */
  async getProductImages(productId: number): Promise<EcommerceProductImage[]> {
    const response = await apiClient.get(`/ecommerce/admin/products/${productId}/images`);
    return response.data?.data ?? response.data ?? [];
  },

  /**
   * Upload image for a product
   * POST /api/ecommerce/admin/products/{productId}/images
   */
  async uploadProductImage(
    productId: number,
    file: File,
    options?: { alt_text?: string; is_primary?: boolean; sort_order?: number }
  ): Promise<EcommerceProductImage> {
    const formData = new FormData();
    formData.append('image', file);

    if (options?.alt_text !== undefined) {
      formData.append('alt_text', options.alt_text);
    }
    if (options?.is_primary !== undefined) {
      formData.append('is_primary', options.is_primary ? '1' : '0');
    }
    if (options?.sort_order !== undefined) {
      formData.append('sort_order', String(options.sort_order));
    }

    const response = await apiClient.post(
      `/ecommerce/admin/products/${productId}/images`,
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    return response.data?.data ?? response.data;
  },

  /**
   * Delete product image
   * DELETE /api/ecommerce/admin/products/{productId}/images/{imageId}
   */
  async deleteProductImage(productId: number, imageId: number): Promise<{ message: string }> {
    const response = await apiClient.delete(
      `/ecommerce/admin/products/${productId}/images/${imageId}`
    );
    return response.data;
  },

  /**
   * Set primary image for a product
   * PUT /api/ecommerce/admin/products/{productId}/images/{imageId}/primary
   */
  async setPrimaryProductImage(
    productId: number,
    imageId: number
  ): Promise<EcommerceProductImage> {
    const response = await apiClient.put(
      `/ecommerce/admin/products/${productId}/images/${imageId}/primary`
    );
    return response.data?.data ?? response.data;
  },

  /**
   * Get orders for admin/operator with search, status filter, and pagination
   * GET /api/ecommerce/admin/orders
   */
  async getOrders(params?: OrderListParams): Promise<LaravelResourceCollection<EcommerceOrder>> {
    const response = await apiClient.get('/ecommerce/admin/orders', {
      params,
    });
    return response.data;
  },

  /**
   * Get order detail by ID for admin
   * GET /api/ecommerce/admin/orders/{id}
   */
  async getOrder(id: number): Promise<EcommerceOrder> {
    const response = await apiClient.get(`/ecommerce/admin/orders/${id}`);
    return response.data?.data ?? response.data;
  },

  /**
   * Update order status and/or payment status
   * PUT /api/ecommerce/admin/orders/{id}
   */
  async updateOrderStatus(
    id: number,
    status?: string,
    notes?: string,
    paymentStatus?: string,
    trackingNumber?: string
  ): Promise<EcommerceOrder> {
    const payload: Record<string, any> = {};
    if (status) payload.status = status;
    if (paymentStatus) payload.payment_status = paymentStatus;
    if (notes !== undefined) payload.notes = notes;
    if (trackingNumber !== undefined) payload.tracking_number = trackingNumber;

    const response = await apiClient.put(`/ecommerce/admin/orders/${id}`, payload);
    return response.data?.data ?? response.data;
  },

  /**
   * Update manual tracking number for an order independently
   * PUT /api/ecommerce/admin/orders/{id}
   */
  async updateTrackingNumber(id: number, trackingNumber: string): Promise<EcommerceOrder> {
    const response = await apiClient.put(`/ecommerce/admin/orders/${id}`, {
      tracking_number: trackingNumber,
    });
    return response.data?.data ?? response.data;
  },

  /**
   * Cancel an order by Admin
   * POST /api/ecommerce/admin/orders/{id}/cancel
   */
  async cancelOrder(id: number, reason: string, notes?: string): Promise<EcommerceOrder> {
    const response = await apiClient.post(`/ecommerce/admin/orders/${id}/cancel`, {
      reason,
      notes,
    });
    return response.data?.data ?? response.data;
  },

  /**
   * Get orders for authenticated customer
   * GET /api/ecommerce/orders
   */
  async getCustomerOrders(): Promise<EcommerceOrder[]> {
    const response = await apiClient.get('/ecommerce/orders');
    return response.data?.data ?? response.data ?? [];
  },

  /**
   * Get single order for authenticated customer
   * GET /api/ecommerce/orders/{id}
   */
  async getCustomerOrder(id: number): Promise<EcommerceOrder> {
    const response = await apiClient.get(`/ecommerce/orders/${id}`);
    return response.data?.data ?? response.data;
  },

  /**
   * Cancel order by Customer
   * POST /api/ecommerce/orders/{id}/cancel
   */
  async cancelCustomerOrder(id: number, reason: string, notes?: string): Promise<EcommerceOrder> {
    const response = await apiClient.post(`/ecommerce/orders/${id}/cancel`, {
      reason,
      notes,
    });
    return response.data?.data ?? response.data;
  },

  /**
   * Upload transfer proof for an order (customer only).
   * Allowed on payment_status: unpaid or rejected.
   * Automatically transitions payment_status to waiting_verification.
   * POST /api/ecommerce/orders/{id}/upload-proof
   */
  async uploadTransferProof(orderId: number, file: File): Promise<EcommerceOrder> {
    const formData = new FormData();
    formData.append('transfer_proof', file);

    const response = await apiClient.post(
      `/ecommerce/orders/${orderId}/upload-proof`,
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
      }
    );
    return response.data?.data ?? response.data;
  },

  /**
   * Get paginated admin notifications
   * GET /api/ecommerce/admin/notifications
   */
  async getNotifications(params?: {
    page?: number;
    per_page?: number;
    unread_only?: boolean;
  }): Promise<AdminNotificationListResponse> {
    const response = await apiClient.get('/ecommerce/admin/notifications', {
      params,
    });
    return response.data;
  },

  /**
   * Get count of unread admin notifications
   * GET /api/ecommerce/admin/notifications/unread-count
   */
  async getUnreadNotificationCount(): Promise<number> {
    const response = await apiClient.get('/ecommerce/admin/notifications/unread-count');
    return response.data?.unread_count ?? 0;
  },

  /**
   * Mark single notification as read
   * PATCH /api/ecommerce/admin/notifications/{id}/read
   */
  async markNotificationAsRead(
    id: string
  ): Promise<{ message: string; unread_count: number }> {
    const response = await apiClient.patch(`/ecommerce/admin/notifications/${id}/read`);
    return response.data;
  },

  /**
   * Mark all notifications as read
   * POST /api/ecommerce/admin/notifications/mark-all-read
   */
  async markAllNotificationsAsRead(): Promise<{ message: string; unread_count: number }> {
    const response = await apiClient.post('/ecommerce/admin/notifications/mark-all-read');
    return response.data;
  },

  /**
   * Get dashboard statistics (products, critical stock, orders needing confirmation)
   * GET /api/ecommerce/admin/dashboard-stats
   */
  async getDashboardStats(): Promise<DashboardStatsResponse> {
    const response = await apiClient.get('/ecommerce/admin/dashboard-stats');
    return response.data;
  },
};

