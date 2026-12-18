const orderService=require("../services/orderService");
class OrderController{
async createOrder(req, res, next) {
    try {
        const userId = req.currentUserId;
        

        const { order, checkout_url } = await orderService.createOrder(
            userId,
            req.body
        );

        return res.status(201).json({
            success: true,
            message: "Order created. Please complete the payment.",
            data: { order, checkout_url },
        });
       


    } catch (error) {
        next(error);
    }
}
async getMyOrders(req, res, next) {
    try {
        const userId = req.currentUserId;

        const orders = await orderService.getMyOrders(userId);

        return res.status(200).json({
            success: true,
            message: "Order history fetched successfully.",
            data: orders,
        });

    } catch (error) {
        next(error);
    }
}

async updateOrderStatus(req, res, next) {
    try {
        const { orderId } = req.params;

        const order = await orderService.updateOrderStatus(
            orderId,
            req.body
        );

        return res.status(200).json({
            success: true,
            message: "Order updated successfully.",
            data: order,
        });

    } catch (error) {
        next(error);
    }
}
async getOrderById(req, res, next) {
    try {
        const order = await orderService.getOrderById(
            req.params.orderId,
            req.currentUserId
        );

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found.",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Order fetched successfully.",
            data: order,
        });
    } catch (error) {
        next(error);
    }
}

async payOrder(req, res, next) {
    try {
        const { checkout_url } = await orderService.payOrder(
            req.params.orderId,
            req.currentUserId
        );

        return res.status(200).json({
            success: true,
            message: "Payment page ready.",
            data: { checkout_url },
        });
    } catch (error) {
        next(error);
    }
}

async verifyPayment(req, res, next) {
    try {
        const order = await orderService.verifyPayment(
            req.params.orderId,
            req.currentUserId,
            req.body?.session_id
        );

        return res.status(200).json({
            success: true,
            message: "Payment checked.",
            data: order,
        });
    } catch (error) {
        next(error);
    }
}

async cancelMyOrder(req, res, next) {
    try {
        const order = await orderService.cancelMyOrder(
            req.params.orderId,
            req.currentUserId
        );

        if (!order) {
            return res.status(400).json({
                success: false,
                message: "This order cannot be cancelled.",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Order cancelled successfully.",
            data: order,
        });
    } catch (error) {
        next(error);
    }
}


}
const orderController=new OrderController()
module.exports=orderController
