package com.pokearena.config;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class RequestLoggingConfig implements WebMvcConfigurer {
    private static final Logger log = LoggerFactory.getLogger("HTTP_REQUESTS");

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(
                new HandlerInterceptor() {
                    @Override
                    public boolean preHandle(
                            HttpServletRequest req, HttpServletResponse res, Object handler) {
                        req.setAttribute("startedNanos", System.nanoTime());
                        return true;
                    }

                    @Override
                    public void afterCompletion(
                            HttpServletRequest req,
                            HttpServletResponse res,
                            Object handler,
                            Exception ex) {
                        long started = (long) req.getAttribute("startedNanos");
                        Authentication auth =
                                SecurityContextHolder.getContext().getAuthentication();
                        String user =
                                auth != null && auth.isAuthenticated()
                                        ? auth.getName()
                                        : "anonymous";
                        log.info(
                                "method={} path={} user={} status={} latency_ms={}",
                                req.getMethod(),
                                req.getRequestURI(),
                                user,
                                res.getStatus(),
                                (System.nanoTime() - started) / 1_000_000.0);
                    }
                });
    }
}
