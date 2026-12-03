package com.pokearena.controller;

import org.springframework.context.support.DefaultMessageSourceResolvable;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.Map;

@RestControllerAdvice
public class ApiExceptionHandler {
    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<Map<String, Object>> validation(MethodArgumentNotValidException ex) {
        var errors =
                ex.getBindingResult().getFieldErrors().stream()
                        .collect(
                                java.util.stream.Collectors.toMap(
                                        e -> e.getField(),
                                        DefaultMessageSourceResolvable::getDefaultMessage,
                                        (a, b) -> a,
                                        LinkedHashMap::new));
        return ResponseEntity.badRequest()
                .body(Map.of("error", "Validation failed", "fields", errors));
    }

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<Map<String, String>> status(ResponseStatusException ex) {
        return ResponseEntity.status(ex.getStatusCode())
                .body(Map.of("error", ex.getReason() == null ? "Request failed" : ex.getReason()));
    }
}
