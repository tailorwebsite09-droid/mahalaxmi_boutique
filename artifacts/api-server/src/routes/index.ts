import { Router, type IRouter } from "express";
import healthRouter from "./health";
import storageRouter from "./storage";
import ordersRouter from "./orders";
import contactRouter from "./contact";
import adminRouter from "./admin";
import productsRouter from "./products";

const router: IRouter = Router();

router.use(healthRouter);
router.use(storageRouter);
router.use(ordersRouter);
router.use(contactRouter);
router.use(adminRouter);
router.use(productsRouter);

export default router;
