import express from "express";
import cors from "cors";
import xss from "xss-clean";
import httpStatus from 'http-status';
import morgan from './config/morgan.js';
import routes from './routes/index.js';
import errors from './middlewares/error.js';
import ApiError from './utils/ApiError.js';


const app = express();

app.use(morgan.successHandler);
app.use(morgan.errorHandler);

// parse json request body
app.use(express.json());

// parse urlencoded request body
app.use(express.urlencoded({ extended: true }));

// sanitize request data
app.use(xss());

// enable cors
app.use(cors());
app.options("*", cors());

// All routes
app.use(routes);

// send back a 404 error for any unknown api request
app.use((req, res, next) => {
  next(new ApiError(httpStatus.NOT_FOUND, "Not found"));
});

// convert error to ApiError, if needed
app.use(errors.errorConverter);

// handle error
app.use(errors.errorHandler);

export default app;
