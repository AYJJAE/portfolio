export const portfolioData = {
    personal: {
        name: "Aarya Joshi",
        title: "I build things that sounded",
        highlightTitle: "impossible till yesterday.",
        subTitle: "Meet Aarya Joshi — a student, builder, and future engineer driven by ambitious ideas and late-night innovation. Working across AI, software, hardware, VLSI, cybersecurity, and sustainability tech, he enjoys transforming futuristic concepts into real, working systems. Most of his projects begin with a single thought:",
        extraSubTitle: "Wait… what if we actually made this?",
        bio: "I specialize in crafting premium web applications that blend clean code, strict TypeScript safety, and butter-smooth microinteractions.",
        aboutParagraphs: [
            "I’m Aarya Joshi, a technology enthusiast, builder, and aspiring engineer driven by a passion for turning ambitious ideas into reality. My interests span software development, artificial intelligence, cybersecurity, electronics, VLSI, embedded systems, and emerging technologies. Whether I’m developing applications, researching innovative solutions, or exploring the intersection of hardware and software, I enjoy tackling complex challenges and creating projects that have real-world impact.",
            "Beyond academics, I’m constantly experimenting with new technologies, participating in hackathons, working on research initiatives, and building products that blend innovation with practicality. From AI-powered platforms and cybersecurity tools to sustainable technology solutions and consumer electronics, I believe technology is most powerful when it improves everyday life. My goal is to continue learning, building, and contributing to the future of engineering through creativity, curiosity, and hands-on innovation."
        ],
        email: "aarya.joshi0305@gmail.com",
        resumeUrl: "https://drive.google.com/file/d/1oKaVjbeq_sEzdLirY4k-v2juTHPsJw_A/view?usp=sharing",
        avatarUrl: "/pfp.jpeg",
        stats: [
            { label: "Years Experience", value: "4+" },
            { label: "Completed Projects", value: "24+" },
            { label: "Active Clients", value: "8+" },
            { label: "Lines of Code", value: "120K+" }
        ]
    },
    skills: [
        {
            title: "Software & Web Development",
            skills: [
                { name: "Programming (C, C++, C#, Java, Python)", level: 90 },
                { name: "App Development (Flutter & React)", level: 90 },
                { name: "Website Creation & Design", level: 90 },
                { name: "Game Development (Unreal Engine 5 & Unity)", level: 90 },
                { name: "Network Designing & Architecture", level: 90, inProgress: true }
            ]
        },
        {
            title: "3D Animation & Design",
            skills: [
                { name: "3D Modeling & Animation (Blender)", level: 90 },
                { name: "Motion Graphics (Adobe After Effects)", level: 90 },
                { name: "Graphic Design (Photoshop, InDesign, Canva)", level: 90 },
                { name: "Critical & Creative Script Writing", level: 90 }
            ]
        },
        {
            title: "Post-Production & Productivity",
            skills: [
                { name: "Video Editing (Premiere Pro, DaVinci & AE)", level: 90 },
                { name: "Office & Google Productivity Suites", level: 90 }
            ]
        },
        {
            title: "Hardware & Embedded Systems",
            skills: [
                { name: "PCB Design & Prototyping (KiCad)", level: 90, inProgress: true },
                { name: "VLSI Design & HDL (Verilog / VHDL)", level: 90, inProgress: true },
                { name: "Microcontrollers (Arduino, ESP32, STM32)", level: 90 },
                { name: "Embedded Systems & IoT Engineering", level: 90 }
            ]
        }
    ],
    projects: [
        {
            id: "dhvani",
            title: "DHVANI",
            description: "Dhvani is an innovative bone conduction headphone system designed to redefine the way people experience sound. Unlike traditional headphones, Dhvani transmits audio vibrations directly through the cheekbones, leaving the ears open to surrounding sounds for a safer, more natural listening experience. Built with a blend of hardware engineering and smart software integration, Dhvani focuses on comfort, accessibility, and immersive audio technology. The project combines embedded systems, Bluetooth connectivity, and mobile app integration to create a modern wearable audio solution suitable for everyday users, fitness enthusiasts, students, and professionals. With its lightweight design and intelligent companion features, Dhvani aims to deliver clear audio communication while maintaining environmental awareness — making it ideal for multitasking, outdoor activities, and future-ready smart audio applications.",
            tags: ["React", "TypeScript", "Next.js", "Web Audio API", "Custom Domain"],
            category: "web",
            demoUrl: "https://mydhvani.com/",
            isPeak: true
        },
        {
            id: "keso",
            title: "KESO",
            description: "A comprehensive digital solution providing automated service pipelines, dynamic client management tools, and seamless user experiences.",
            tags: ["React", "TypeScript", "Tailwind CSS", "Vite"],
            category: "web",
            demoUrl: "https://kesofinal1.vercel.app/"
        },
        {
            id: "dataviz",
            title: "DATAVIZ",
            description: "Advanced interactive data visualization and analytics dashboard showcasing real-time data metrics, high-performance charting, and analytical tools.",
            tags: ["React", "TypeScript", "D3.js", "Chart.js", "Data Viz"],
            category: "web",
            demoUrl: "https://dataviz-ashy.vercel.app/"
        },
        {
            id: "expense-iq",
            title: "EXPENSE-IQ",
            description: "Intelligent financial tracking and personal budget management platform featuring monthly planning, spending analytics, and insights.",
            tags: ["React", "TypeScript", "Tailwind CSS", "Financial Tools"],
            category: "web",
            demoUrl: "https://expense-iq-nu.vercel.app/"
        },
        {
            id: "treeva",
            title: "TREEVA",
            description: "An environmental sustainability platform mapping forestry datasets, ecological footprints, and tree-planting achievements.",
            tags: ["React", "TypeScript", "Geospatial", "Sustainability"],
            category: "web",
            demoUrl: "https://treeva.vercel.app/"
        },
        {
            id: "facepay",
            title: "FACEPAY",
            description: "Next-generation biometric-driven payment verification concept utilizing high-accuracy facial recognition pipelines.",
            tags: ["React", "Webcam API", "AI Detection", "Digital Security"],
            category: "web",
            demoUrl: "https://facepay-one.vercel.app/"
        },
        {
            id: "messmate",
            title: "MESSMATE",
            description: "Collaborative meal tracking and dining operations application designed to streamline student menu scheduling and dietary reporting.",
            tags: ["React", "TypeScript", "Node.js", "Database Systems"],
            category: "web",
            demoUrl: "https://messmatev1.vercel.app/"
        },
        {
            id: "thermora",
            title: "THERMORA",
            description: "Smart ambient temperature monitoring interface visualizing environmental IoT sensory data streams in real time.",
            tags: ["React", "TypeScript", "IoT", "WebSockets", "Charts"],
            category: "web",
            demoUrl: "https://thermora.vercel.app/"
        },
        {
            id: "methylpredict",
            title: "METHYLPREDICT",
            description: "Bioinformatics predictive tool for analysis and classification of DNA methylation profiles to accelerate genomic research.",
            tags: ["Bioinformatics", "React", "TypeScript", "Machine Learning"],
            category: "web",
            demoUrl: "https://methylpredict.vercel.app/"
        }
    ],
    experience: [
        {
            id: "edu-1",
            role: "Bachelor of Engineering - BE, Electronics Engineering (VLSI)",
            company: "vidyavardhini college of engineering and technology",
            location: "Mumbai, India",
            period: "Sep 2025 – Jun 2028 (currently pursuing)",
            description: [
                "Pursuing Electronics Engineering specializing in VLSI design, semiconductor architectures, and hardware-software co-design."
            ]
        },
        {
            id: "edu-2",
            role: "Diploma, Electronics and Telecommunication Engineering",
            company: "Thakur Polytechnic",
            location: "Mumbai, India",
            period: "Sep 2022 – Jun 2025",
            description: [
                "Academics & Certifications: Grade - First Class With Distinction. Earned 72 e-certificates from Infosys Springboard and completed a Diploma in Cloud Computing (AWS, Cisco Packet Tracer).",
                "Leadership & Advocacy: Served as Chairman of the ISTE Student Chapter MH116 (member since Sept 2023), ISTE/Green Club Social Media Manager, Green Club Committee Volunteer, and EJ Magazine Committee Member.",
                "Event Lead & Organizer: Student Lead for Technofest 2024 (State level Project Competition), Tech Team Co-Lead for Farewell 2024, and organizer of MUN & Gamers Gauntlet events at Tantra 2024 and Vortex 2025.",
                "Anchoring & Production: Appointed Anchoring Head for Goonj 2023-2024 and worked in the Goonj Tech Team (sound mixing, segment films, and trailer production). Performed formal and informal anchoring for Goonj 2022-2023.",
                "Public Speaking & Awards: Won Winner (Elocution) & 1st Runner Up (Auction Skills) at IIC Fiesta 2023-2024. Secured Best Speaker (Extempore) and 1st Runner Up (Debate) at Thakur Polytechnic in 2022. 2nd Runner Up in Model Making (Engineers Day 2023)."
            ]
        },
        {
            id: "edu-3",
            role: "International General Certificate of Secondary Education, GCSE",
            company: "Thakur School of Global Education - Cambridge",
            location: "Mumbai, India",
            period: "Mar 2014 – Jun 2022",
            description: [
                "Leadership Role: Appointed and served as Head Boy of the school.",
                "Speech & MUN: Won the Best Speaker Award representing Lok Sabha at the Diplomathon Model United Nations (MUN) in 2022.",
                "Completed International GCSE under the Cambridge curriculum with strong foundational training in mathematics, science, and computing."
            ]
        }
    ],
    competitions: [
        // --- Recent Competitions ---
        {
            event: "Aarohan 2026 – Moot Court Debate",
            placement: "Winner",
            level: "State",
            year: "2026",
            prize: "₹1,500"
        },
        {
            event: "MSBTE State Level Project Competition",
            placement: "Winner",
            level: "State",
            year: "2025",
            prize: "₹1,00,000"
        },
        {
            event: "Dipex 2025 – Healthcare Technology",
            placement: "Winner",
            level: "National",
            year: "2025",
            prize: "₹10,000"
        },
        {
            event: "BVIT 2025",
            placement: "Winner",
            level: "Inter-College",
            year: "2025",
            prize: "₹10,000"
        },
        {
            event: "Technofest 2025",
            placement: "Winner",
            level: "College",
            year: "2025"
        },
        {
            event: "National Level Technical Paper Presentation",
            placement: "Winner",
            level: "National",
            year: "2025",
            prize: "₹1,500"
        },
        {
            event: "Ace 2.0 Hackathon",
            placement: "Runner Up",
            level: "National",
            year: "2025",
            prize: "₹3,000"
        },
        {
            event: "Adappt Hackathon",
            placement: "Runner Up",
            level: "National",
            year: "2025",
            prize: "₹3,000"
        },
        {
            event: "Vortex 2025 – Technical Paper Presentation",
            placement: "Runner Up",
            level: "State",
            year: "2025",
            prize: "₹1,000"
        },
        {
            event: "NMIMS GDG Hackathon",
            placement: "Top 20",
            level: "Inter-College",
            year: "2025"
        },
        {
            event: "Hackspark 1.0 Hackathon",
            placement: "Participant",
            level: "State",
            year: "2025"
        },
        // --- Earlier Competitions ---
        {
            event: "IIC Fiesta – Elocution",
            placement: "Winner",
            level: "College",
            year: "2023-24",
            prize: "₹1,500"
        },
        {
            event: "Diplomathon MUN – Lok Sabha",
            placement: "Best Speaker",
            level: "Inter-School",
            year: "2022"
        },
        {
            event: "Extempore – Thakur Polytechnic",
            placement: "Best Speaker",
            level: "College",
            year: "2022"
        },
        {
            event: "IIC Fiesta – Auction Skills",
            placement: "1st Runner Up",
            level: "College",
            year: "2023-24"
        },
        {
            event: "Debate – Thakur Polytechnic",
            placement: "1st Runner Up",
            level: "College",
            year: "2022"
        },
        {
            event: "Model Making – Engineers Day",
            placement: "2nd Runner Up",
            level: "College",
            year: "2023"
        }
    ],
    affiliates: [
        {
            name: "Aarya Joshi",
            role: "Founder & Lead Builder",
            category: "builders",
            linkedinUrl: "https://www.linkedin.com/in/aarya-joshi-877b93245/",
            avatarUrl: "/pfp.jpeg",
            subText: "Portfolio Owner",
            isOwner: true,
            isGold: true
        },
        {
            name: "Siddhesh Patil",
            role: "Hardware & Embedded Systems Developer",
            category: "builders",
            linkedinUrl: "https://www.linkedin.com/in/aarya-joshi-877b93245/",
            subText: "DHVANI Co-Developer"
        },
        {
            name: "Sneha Iyer",
            role: "Full Stack Web Developer",
            category: "builders",
            linkedinUrl: "https://www.linkedin.com/in/aarya-joshi-877b93245/",
            subText: "Hackathon Teammate"
        },
        {
            name: "Dr. Rajesh Bansal",
            role: "Professor & VLSI Mentor",
            category: "mentors",
            linkedinUrl: "https://www.linkedin.com/in/aarya-joshi-877b93245/",
            subText: "Academic Advisor"
        },
        {
            name: "Ishaan Mehta",
            role: "ISTE Student Chapter Co-Lead",
            category: "peers",
            linkedinUrl: "https://www.linkedin.com/in/aarya-joshi-877b93245/",
            subText: "ISTE Committee"
        },
        {
            name: "Riya Sharma",
            role: "VLSI Research Intern",
            category: "peers",
            linkedinUrl: "https://www.linkedin.com/in/aarya-joshi-877b93245/",
            subText: "VCET Classmate"
        },
        {
            name: "Amit Deshmukh",
            role: "Senior Firmware Engineer",
            category: "network",
            linkedinUrl: "https://www.linkedin.com/in/aarya-joshi-877b93245/",
            subText: "Industry Connection"
        }
    ],
    socials: {
        github: "https://github.com/AYJJAE",
        linkedin: "https://www.linkedin.com/in/aarya-joshi-877b93245/",
        email: "aarya.joshi0305@gmail.com",
        web3formsKey: "ab294443-97a7-4717-8669-c9cfcf9d64f2"
    },
    certifications: [
        {
            id: "genai-leader",
            title: "Generative AI Leader Professional Certificate",
            issuer: "Google Cloud",
            date: "Aug 2025",
            url: "https://coursera.org/share/2608c6f025109f25d384ed41b8c66dd7",
            tags: ["Google Cloud", "Generative AI", "Leadership", "Machine Learning"]
        },
        {
            id: "prompting-essentials",
            title: "Google Prompting Essentials Specialization",
            issuer: "Google",
            date: "Aug 2025",
            url: "https://coursera.org/share/3e7bc6980d2b0e8eb3b54d30151ccfdd",
            tags: ["Google", "Prompt Engineering", "Generative AI", "AI Productivity"]
        }
    ]
};
