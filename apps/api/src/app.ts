import express = require("express");
import cors = require("cors");
import xss = require("xss-clean");
import httpStatus = require('http-status');
import morgan = require('./config/morgan');
import routes = require('./routes');
import errors = require('./middlewares/error');
import ApiError = require('./utils/ApiError');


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

export = app;
