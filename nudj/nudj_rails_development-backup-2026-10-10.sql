--
-- PostgreSQL database dump
--

\restrict eIS0CXje0Ls3yZqiVHogmHeQfsDMMbR88eTAKDFQFPxve6Smk1e5iTNpGa1dCLV

-- Dumped from database version 14.22 (Homebrew)
-- Dumped by pg_dump version 14.22 (Homebrew)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: active_admin_comments; Type: TABLE; Schema: public; Owner: polo
--

CREATE TABLE public.active_admin_comments (
    id bigint NOT NULL,
    namespace character varying,
    body text,
    resource_type character varying,
    resource_id bigint,
    author_type character varying,
    author_id bigint,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL
);


ALTER TABLE public.active_admin_comments OWNER TO polo;

--
-- Name: active_admin_comments_id_seq; Type: SEQUENCE; Schema: public; Owner: polo
--

CREATE SEQUENCE public.active_admin_comments_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER TABLE public.active_admin_comments_id_seq OWNER TO polo;

--
-- Name: active_admin_comments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: polo
--

ALTER SEQUENCE public.active_admin_comments_id_seq OWNED BY public.active_admin_comments.id;


--
-- Name: admin_users; Type: TABLE; Schema: public; Owner: polo
--

CREATE TABLE public.admin_users (
    id bigint NOT NULL,
    email character varying DEFAULT ''::character varying NOT NULL,
    encrypted_password character varying DEFAULT ''::character varying NOT NULL,
    reset_password_token character varying,
    reset_password_sent_at timestamp(6) without time zone,
    remember_created_at timestamp(6) without time zone,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL
);


ALTER TABLE public.admin_users OWNER TO polo;

--
-- Name: admin_users_id_seq; Type: SEQUENCE; Schema: public; Owner: polo
--

CREATE SEQUENCE public.admin_users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER TABLE public.admin_users_id_seq OWNER TO polo;

--
-- Name: admin_users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: polo
--

ALTER SEQUENCE public.admin_users_id_seq OWNED BY public.admin_users.id;


--
-- Name: application_events; Type: TABLE; Schema: public; Owner: polo
--

CREATE TABLE public.application_events (
    id bigint NOT NULL,
    application_id bigint NOT NULL,
    from_status character varying,
    to_status character varying NOT NULL,
    note text,
    occurred_at timestamp(6) without time zone NOT NULL,
    slug character varying NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL
);


ALTER TABLE public.application_events OWNER TO polo;

--
-- Name: application_events_id_seq; Type: SEQUENCE; Schema: public; Owner: polo
--

CREATE SEQUENCE public.application_events_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER TABLE public.application_events_id_seq OWNER TO polo;

--
-- Name: application_events_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: polo
--

ALTER SEQUENCE public.application_events_id_seq OWNED BY public.application_events.id;


--
-- Name: applications; Type: TABLE; Schema: public; Owner: polo
--

CREATE TABLE public.applications (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    company_name character varying NOT NULL,
    role_title character varying NOT NULL,
    job_posting_url character varying,
    location character varying,
    status integer DEFAULT 0 NOT NULL,
    applied_on date,
    notes text,
    slug character varying NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL
);


ALTER TABLE public.applications OWNER TO polo;

--
-- Name: applications_id_seq; Type: SEQUENCE; Schema: public; Owner: polo
--

CREATE SEQUENCE public.applications_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER TABLE public.applications_id_seq OWNER TO polo;

--
-- Name: applications_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: polo
--

ALTER SEQUENCE public.applications_id_seq OWNED BY public.applications.id;


--
-- Name: ar_internal_metadata; Type: TABLE; Schema: public; Owner: polo
--

CREATE TABLE public.ar_internal_metadata (
    key character varying NOT NULL,
    value character varying,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL
);


ALTER TABLE public.ar_internal_metadata OWNER TO polo;

--
-- Name: schema_migrations; Type: TABLE; Schema: public; Owner: polo
--

CREATE TABLE public.schema_migrations (
    version character varying NOT NULL
);


ALTER TABLE public.schema_migrations OWNER TO polo;

--
-- Name: users; Type: TABLE; Schema: public; Owner: polo
--

CREATE TABLE public.users (
    id bigint NOT NULL,
    email character varying NOT NULL,
    password_digest character varying,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL,
    slug character varying NOT NULL,
    google_uid character varying,
    apple_uid character varying
);


ALTER TABLE public.users OWNER TO polo;

--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: polo
--

CREATE SEQUENCE public.users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER TABLE public.users_id_seq OWNER TO polo;

--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: polo
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: active_admin_comments id; Type: DEFAULT; Schema: public; Owner: polo
--

ALTER TABLE ONLY public.active_admin_comments ALTER COLUMN id SET DEFAULT nextval('public.active_admin_comments_id_seq'::regclass);


--
-- Name: admin_users id; Type: DEFAULT; Schema: public; Owner: polo
--

ALTER TABLE ONLY public.admin_users ALTER COLUMN id SET DEFAULT nextval('public.admin_users_id_seq'::regclass);


--
-- Name: application_events id; Type: DEFAULT; Schema: public; Owner: polo
--

ALTER TABLE ONLY public.application_events ALTER COLUMN id SET DEFAULT nextval('public.application_events_id_seq'::regclass);


--
-- Name: applications id; Type: DEFAULT; Schema: public; Owner: polo
--

ALTER TABLE ONLY public.applications ALTER COLUMN id SET DEFAULT nextval('public.applications_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: polo
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Data for Name: active_admin_comments; Type: TABLE DATA; Schema: public; Owner: polo
--

COPY public.active_admin_comments (id, namespace, body, resource_type, resource_id, author_type, author_id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: admin_users; Type: TABLE DATA; Schema: public; Owner: polo
--

COPY public.admin_users (id, email, encrypted_password, reset_password_token, reset_password_sent_at, remember_created_at, created_at, updated_at) FROM stdin;
1	paulo@mail.com	$2a$12$mIMhl8v.Fwn1a55lT1O5ruD8qBwBOApiJ2zvb0knPGZMMqsxoudlS	\N	\N	\N	2026-08-27 20:49:45.780607	2026-08-27 20:49:45.780607
\.


--
-- Data for Name: application_events; Type: TABLE DATA; Schema: public; Owner: polo
--

COPY public.application_events (id, application_id, from_status, to_status, note, occurred_at, slug, created_at, updated_at) FROM stdin;
5	3	\N	applied	\N	2026-08-05 20:57:20.222901	zugtjkxrpkr7	2026-08-05 20:57:20.230631	2026-08-05 20:57:20.230631
\.


--
-- Data for Name: applications; Type: TABLE DATA; Schema: public; Owner: polo
--

COPY public.applications (id, user_id, company_name, role_title, job_posting_url, location, status, applied_on, notes, slug, created_at, updated_at) FROM stdin;
3	3	Google	Developer	\N	\N	0	\N	Hehe	sxg4vczmm12q	2026-08-05 20:57:20.212063	2026-08-05 20:57:20.212063
\.


--
-- Data for Name: ar_internal_metadata; Type: TABLE DATA; Schema: public; Owner: polo
--

COPY public.ar_internal_metadata (key, value, created_at, updated_at) FROM stdin;
environment	development	2026-08-05 19:10:27.404084	2026-08-05 19:10:27.404085
\.


--
-- Data for Name: schema_migrations; Type: TABLE DATA; Schema: public; Owner: polo
--

COPY public.schema_migrations (version) FROM stdin;
20260724171712
20260805200211
20260805200437
20260805200438
20260826183003
20260826183446
20260826222328
20260826222330
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: polo
--

COPY public.users (id, email, password_digest, created_at, updated_at, slug, google_uid, apple_uid) FROM stdin;
1	alice@example.com	$2a$12$e8Od5joZyw8SuTnX55SkYulbj7oH4M8ALvbq9uFIuB.lSRdwHkJPi	2026-08-05 19:11:14.672266	2026-08-05 19:11:14.672266	l9ptrsipsxyu	\N	\N
2	bob@example.com	$2a$12$NHYbWsnPtS4IoBadCF8C9OoWlnVTTNcQm6CR9XDBR4/hhyg/Nkiq6	2026-08-05 19:11:14.919446	2026-08-05 19:11:14.919446	ucf1kssk12ee	\N	\N
3	test@mail.com	$2a$12$X0rWaE7emHCl5fsHhgth/ePcIlcxPens191tFhFzvGV65dymyFecu	2026-08-05 19:11:15.165377	2026-08-05 19:11:15.165377	sd2hgsmajy25	\N	\N
\.


--
-- Name: active_admin_comments_id_seq; Type: SEQUENCE SET; Schema: public; Owner: polo
--

SELECT pg_catalog.setval('public.active_admin_comments_id_seq', 1, false);


--
-- Name: admin_users_id_seq; Type: SEQUENCE SET; Schema: public; Owner: polo
--

SELECT pg_catalog.setval('public.admin_users_id_seq', 1, true);


--
-- Name: application_events_id_seq; Type: SEQUENCE SET; Schema: public; Owner: polo
--

SELECT pg_catalog.setval('public.application_events_id_seq', 5, true);


--
-- Name: applications_id_seq; Type: SEQUENCE SET; Schema: public; Owner: polo
--

SELECT pg_catalog.setval('public.applications_id_seq', 3, true);


--
-- Name: users_id_seq; Type: SEQUENCE SET; Schema: public; Owner: polo
--

SELECT pg_catalog.setval('public.users_id_seq', 5, true);


--
-- Name: active_admin_comments active_admin_comments_pkey; Type: CONSTRAINT; Schema: public; Owner: polo
--

ALTER TABLE ONLY public.active_admin_comments
    ADD CONSTRAINT active_admin_comments_pkey PRIMARY KEY (id);


--
-- Name: admin_users admin_users_pkey; Type: CONSTRAINT; Schema: public; Owner: polo
--

ALTER TABLE ONLY public.admin_users
    ADD CONSTRAINT admin_users_pkey PRIMARY KEY (id);


--
-- Name: application_events application_events_pkey; Type: CONSTRAINT; Schema: public; Owner: polo
--

ALTER TABLE ONLY public.application_events
    ADD CONSTRAINT application_events_pkey PRIMARY KEY (id);


--
-- Name: applications applications_pkey; Type: CONSTRAINT; Schema: public; Owner: polo
--

ALTER TABLE ONLY public.applications
    ADD CONSTRAINT applications_pkey PRIMARY KEY (id);


--
-- Name: ar_internal_metadata ar_internal_metadata_pkey; Type: CONSTRAINT; Schema: public; Owner: polo
--

ALTER TABLE ONLY public.ar_internal_metadata
    ADD CONSTRAINT ar_internal_metadata_pkey PRIMARY KEY (key);


--
-- Name: schema_migrations schema_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: polo
--

ALTER TABLE ONLY public.schema_migrations
    ADD CONSTRAINT schema_migrations_pkey PRIMARY KEY (version);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: polo
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: index_active_admin_comments_on_author; Type: INDEX; Schema: public; Owner: polo
--

CREATE INDEX index_active_admin_comments_on_author ON public.active_admin_comments USING btree (author_type, author_id);


--
-- Name: index_active_admin_comments_on_namespace; Type: INDEX; Schema: public; Owner: polo
--

CREATE INDEX index_active_admin_comments_on_namespace ON public.active_admin_comments USING btree (namespace);


--
-- Name: index_active_admin_comments_on_resource; Type: INDEX; Schema: public; Owner: polo
--

CREATE INDEX index_active_admin_comments_on_resource ON public.active_admin_comments USING btree (resource_type, resource_id);


--
-- Name: index_admin_users_on_email; Type: INDEX; Schema: public; Owner: polo
--

CREATE UNIQUE INDEX index_admin_users_on_email ON public.admin_users USING btree (email);


--
-- Name: index_admin_users_on_reset_password_token; Type: INDEX; Schema: public; Owner: polo
--

CREATE UNIQUE INDEX index_admin_users_on_reset_password_token ON public.admin_users USING btree (reset_password_token);


--
-- Name: index_application_events_on_application_id; Type: INDEX; Schema: public; Owner: polo
--

CREATE INDEX index_application_events_on_application_id ON public.application_events USING btree (application_id);


--
-- Name: index_application_events_on_slug; Type: INDEX; Schema: public; Owner: polo
--

CREATE UNIQUE INDEX index_application_events_on_slug ON public.application_events USING btree (slug);


--
-- Name: index_applications_on_slug; Type: INDEX; Schema: public; Owner: polo
--

CREATE UNIQUE INDEX index_applications_on_slug ON public.applications USING btree (slug);


--
-- Name: index_applications_on_user_id; Type: INDEX; Schema: public; Owner: polo
--

CREATE INDEX index_applications_on_user_id ON public.applications USING btree (user_id);


--
-- Name: index_applications_on_user_id_and_applied_on; Type: INDEX; Schema: public; Owner: polo
--

CREATE INDEX index_applications_on_user_id_and_applied_on ON public.applications USING btree (user_id, applied_on);


--
-- Name: index_applications_on_user_id_and_status; Type: INDEX; Schema: public; Owner: polo
--

CREATE INDEX index_applications_on_user_id_and_status ON public.applications USING btree (user_id, status);


--
-- Name: index_users_on_apple_uid; Type: INDEX; Schema: public; Owner: polo
--

CREATE UNIQUE INDEX index_users_on_apple_uid ON public.users USING btree (apple_uid);


--
-- Name: index_users_on_email; Type: INDEX; Schema: public; Owner: polo
--

CREATE UNIQUE INDEX index_users_on_email ON public.users USING btree (email);


--
-- Name: index_users_on_google_uid; Type: INDEX; Schema: public; Owner: polo
--

CREATE UNIQUE INDEX index_users_on_google_uid ON public.users USING btree (google_uid);


--
-- Name: index_users_on_slug; Type: INDEX; Schema: public; Owner: polo
--

CREATE UNIQUE INDEX index_users_on_slug ON public.users USING btree (slug);


--
-- Name: applications fk_rails_703c720730; Type: FK CONSTRAINT; Schema: public; Owner: polo
--

ALTER TABLE ONLY public.applications
    ADD CONSTRAINT fk_rails_703c720730 FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: application_events fk_rails_ae2a3c3469; Type: FK CONSTRAINT; Schema: public; Owner: polo
--

ALTER TABLE ONLY public.application_events
    ADD CONSTRAINT fk_rails_ae2a3c3469 FOREIGN KEY (application_id) REFERENCES public.applications(id);


--
-- PostgreSQL database dump complete
--

\unrestrict eIS0CXje0Ls3yZqiVHogmHeQfsDMMbR88eTAKDFQFPxve6Smk1e5iTNpGa1dCLV

