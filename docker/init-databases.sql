-- AI-generated: Initialize both databases for the real-time-chat monorepo.
-- This script runs once on first container startup via docker-entrypoint-initdb.d.

CREATE DATABASE user_service;
CREATE DATABASE chat_service;
