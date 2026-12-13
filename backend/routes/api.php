<?php

use App\Http\Controllers\UserController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
|
| Here is where you can register API routes for your application. These
| routes are loaded by the RouteServiceProvider and all of them will
| be assigned to the "api" middleware group. Make something great!
|
*/

Route::middleware('auth:sanctum')->get('/user', function (Request $request) {
    return $request->user();
});

//user
Route::post('/register', [UserController::class, 'register']); //tambah data
Route::post('/login', [UserController::class, 'login']); //login
Route::put('/updateuserbyid/{id}', [UserController::class, 'update']); //update data
//sidebar
Route::get('/user/{userId}/sidebars', [UserController::class, 'getUserWithSidebars']); //get data with sidebar
Route::get('/getallusersidebar', [UserController::class, 'getAllUsers']); //get all data
Route::post('/sidebars/update-status', [UserController::class, 'updateSidebarStatus']); //update status
Route::put('/sync-user-sidebars', [UserController::class, 'syncUserSidebars']); //sync user sidebar

//verify user
Route::post('/verify-user', [UserController::class, 'verifyUser']); //verify user

// ==========================================
// Kelola Admin / Operator Routes
// ==========================================
Route::get('/getoperator', [UserController::class, 'getOperators']);
Route::post('/tambahoperator', [UserController::class, 'addOperator']);
Route::put('/updateoperator/{id}', [UserController::class, 'updateOperator']);
Route::delete('/deleteoperator/{id}', [UserController::class, 'deleteOperator']);

// ==========================================
// KREZOEMA Ecommerce Routes (Stage 11 - 15)
// ==========================================
Route::prefix('ecommerce')->group(function () {
    // Public Catalog Endpoints
    Route::get('/categories', [\App\Http\Controllers\Ecommerce\CategoryController::class, 'index']);
    Route::get('/products', [\App\Http\Controllers\Ecommerce\ProductController::class, 'index']);
    Route::get('/products/{slug}', [\App\Http\Controllers\Ecommerce\ProductController::class, 'show']);
    Route::get('/products/{slug}/reviews', [\App\Http\Controllers\Ecommerce\ProductReviewController::class, 'indexByProduct']);
    Route::get('/products/{slug}/rating-stats', [\App\Http\Controllers\Ecommerce\ProductReviewController::class, 'statsByProduct']);

    // Customer Authentication (Stage 12)
    Route::prefix('auth')->group(function () {
        Route::post('/register', [\App\Http\Controllers\Ecommerce\CustomerAuthController::class, 'register']);
        Route::post('/login', [\App\Http\Controllers\Ecommerce\CustomerAuthController::class, 'login']);

        Route::middleware('auth:sanctum')->group(function () {
            Route::post('/logout', [\App\Http\Controllers\Ecommerce\CustomerAuthController::class, 'logout']);
            Route::get('/me', [\App\Http\Controllers\Ecommerce\CustomerAuthController::class, 'me']);
            Route::put('/profile', [\App\Http\Controllers\Ecommerce\CustomerAuthController::class, 'updateProfile']);
        });
    });

    // Customer Addresses (Stage 12)
    Route::middleware('auth:sanctum')->group(function () {
        Route::get('/addresses', [\App\Http\Controllers\Ecommerce\CustomerAddressController::class, 'index']);
        Route::post('/addresses', [\App\Http\Controllers\Ecommerce\CustomerAddressController::class, 'store']);
        Route::get('/addresses/{id}', [\App\Http\Controllers\Ecommerce\CustomerAddressController::class, 'show']);
        Route::put('/addresses/{id}', [\App\Http\Controllers\Ecommerce\CustomerAddressController::class, 'update']);
        Route::delete('/addresses/{id}', [\App\Http\Controllers\Ecommerce\CustomerAddressController::class, 'destroy']);
        Route::post('/addresses/{id}/default', [\App\Http\Controllers\Ecommerce\CustomerAddressController::class, 'setDefault']);
    });

    // Shipping Calculation (Stage 15) — accessible by customer
    Route::post('/shipping/calculate', [\App\Http\Controllers\Ecommerce\ShippingController::class, 'calculate']);

    // Customer Orders (Stage 14)
    Route::middleware('auth:sanctum')->group(function () {
        Route::get('/orders', [\App\Http\Controllers\Ecommerce\OrderController::class, 'index']);
        Route::post('/orders', [\App\Http\Controllers\Ecommerce\OrderController::class, 'store']);
        Route::get('/orders/{id}', [\App\Http\Controllers\Ecommerce\OrderController::class, 'show']);
        Route::post('/orders/{id}/confirm-payment', [\App\Http\Controllers\Ecommerce\OrderController::class, 'confirmPayment']);
        Route::post('/orders/{id}/upload-proof', [\App\Http\Controllers\Ecommerce\OrderController::class, 'uploadTransferProof']);
        Route::post('/orders/{id}/cancel', [\App\Http\Controllers\Ecommerce\OrderController::class, 'cancel']);

        // Customer Product Reviews
        Route::post('/reviews', [\App\Http\Controllers\Ecommerce\ProductReviewController::class, 'store']);
        Route::get('/reviews/my', [\App\Http\Controllers\Ecommerce\ProductReviewController::class, 'myReviews']);
        Route::get('/order-items/{orderItemId}/review-status', [\App\Http\Controllers\Ecommerce\ProductReviewController::class, 'orderItemStatus']);
    });

    // Admin Endpoints — ALL protected by auth:sanctum + admin middleware
    Route::prefix('admin')->middleware(['auth:sanctum', 'admin'])->group(function () {
        // Admin Products
        Route::get('/products/{id}', [\App\Http\Controllers\Ecommerce\AdminProductController::class, 'show']);
        Route::post('/products', [\App\Http\Controllers\Ecommerce\AdminProductController::class, 'store']);
        Route::put('/products/{id}', [\App\Http\Controllers\Ecommerce\AdminProductController::class, 'update']);
        Route::delete('/products/{id}', [\App\Http\Controllers\Ecommerce\AdminProductController::class, 'destroy']);

        // Admin Product Images
        Route::get('/products/{productId}/images', [\App\Http\Controllers\Ecommerce\AdminProductImageController::class, 'index']);
        Route::post('/products/{productId}/images', [\App\Http\Controllers\Ecommerce\AdminProductImageController::class, 'store']);
        Route::delete('/products/{productId}/images/{imageId}', [\App\Http\Controllers\Ecommerce\AdminProductImageController::class, 'destroy']);
        Route::put('/products/{productId}/images/{imageId}/primary', [\App\Http\Controllers\Ecommerce\AdminProductImageController::class, 'setPrimary']);

        // Admin Categories
        Route::get('/categories', [\App\Http\Controllers\Ecommerce\AdminCategoryController::class, 'index']);
        Route::post('/categories', [\App\Http\Controllers\Ecommerce\AdminCategoryController::class, 'store']);
        Route::get('/categories/{id}', [\App\Http\Controllers\Ecommerce\AdminCategoryController::class, 'show']);
        Route::put('/categories/{id}', [\App\Http\Controllers\Ecommerce\AdminCategoryController::class, 'update']);
        Route::delete('/categories/{id}', [\App\Http\Controllers\Ecommerce\AdminCategoryController::class, 'destroy']);

        // Admin Shipping Rates Management (Stage 15)
        Route::get('/shipping-rates', [\App\Http\Controllers\Ecommerce\ShippingController::class, 'indexRates']);
        Route::post('/shipping-rates', [\App\Http\Controllers\Ecommerce\ShippingController::class, 'storeRate']);
        Route::put('/shipping-rates/{id}', [\App\Http\Controllers\Ecommerce\ShippingController::class, 'updateRate']);
        Route::delete('/shipping-rates/{id}', [\App\Http\Controllers\Ecommerce\ShippingController::class, 'destroyRate']);

        // Admin Orders
        Route::get('/orders', [\App\Http\Controllers\Ecommerce\AdminOrderController::class, 'index']);
        Route::get('/orders/{id}', [\App\Http\Controllers\Ecommerce\AdminOrderController::class, 'show']);
        Route::put('/orders/{id}', [\App\Http\Controllers\Ecommerce\AdminOrderController::class, 'update']);
        Route::post('/orders/{id}/cancel', [\App\Http\Controllers\Ecommerce\AdminOrderController::class, 'cancel']);

        // Admin Dashboard Stats
        Route::get('/dashboard-stats', [\App\Http\Controllers\Ecommerce\AdminOrderController::class, 'dashboardStats']);

        // Admin Notifications
        Route::get('/notifications', [\App\Http\Controllers\Ecommerce\AdminNotificationController::class, 'index']);
        Route::get('/notifications/unread-count', [\App\Http\Controllers\Ecommerce\AdminNotificationController::class, 'unreadCount']);
        Route::match(['patch', 'post'], '/notifications/{id}/read', [\App\Http\Controllers\Ecommerce\AdminNotificationController::class, 'markAsRead']);
        Route::post('/notifications/mark-all-read', [\App\Http\Controllers\Ecommerce\AdminNotificationController::class, 'markAllAsRead']);
    });
});
