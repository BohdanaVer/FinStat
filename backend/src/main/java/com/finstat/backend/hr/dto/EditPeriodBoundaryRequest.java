package com.finstat.backend.hr.dto;

/** Редагування лівої межі періоду (валідно і для норм, і для призначень професій). */
public record EditPeriodBoundaryRequest(String newValidFrom) {}
